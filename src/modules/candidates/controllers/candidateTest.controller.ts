import { Request, Response } from 'express';
import { v4 as uuid } from 'uuid';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';

// Email service function using the provided API
const sendEmailViaService = async (jobId: string, userId: string, candidateIds: string[]) => {
    try {
      const emailPayload = {
        jobId,
        userId,
        candidateIds
      };
  
      const response = await fetch('http://44.222.228.28/api/email/send', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(emailPayload)
      });
  
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Email service error: ${response.status} - ${errorData.message || 'Unknown error'}`);
      }
  
      const result = await response.json();
      console.log('Email service response:', result);
      return result;
    } catch (error) {
      console.error('Error calling email service:', error);
      throw error;
    }
  };
  
  export const sendTestToSelectedCandidates = async (req: Request, res: Response) => {
    try {
      const { jobId, candidateIds, userId } = req.body;
  
      // Validation
      if (!jobId) {
         errorResponse(res, {}, {}, 'Job ID is required', 400);
         return
      }
  
      if (!candidateIds || !Array.isArray(candidateIds) || candidateIds.length === 0) {
         errorResponse(res, {}, {}, 'Candidate IDs array is required and cannot be empty', 400);
         return
      }
  
      if (!userId) {
         errorResponse(res, {}, {}, 'User ID is required', 400);
         return
      }
  
      // Verify job exists and is active with test requirement
      const job = await prisma.job.findFirst({
        where: { 
          id: jobId,
          isActive: true
        },
        include: {
          jobRole: true,
          project: true,
          currentStatus: true
        }
      });
  
      if (!job) {
         errorResponse(res, {}, {}, 'Job not found or inactive', 404);
         return
      }
  
      // Check if test is required for this job
      if (!job.isTestRequired) {
         errorResponse(res, {}, {}, 'Test is not required for this job', 400);
         return
      }
  
      // Check job status - only allow for OPEN jobs
      if (job.currentStatus?.status !== 'OPEN') {
         errorResponse(res, {}, {}, 'Test can only be sent for jobs with OPEN status', 400);
         return
      }
  
      // Verify user exists and is active
      const user = await prisma.user.findFirst({
        where: { 
          id: userId,
          isActive: true
        }
      });
  
      if (!user) {
         errorResponse(res, {}, {}, 'User not found or inactive', 404);
         return
      }
  
      // Get all candidate jobs for the specified job and candidates with detailed validation
      const candidateJobs = await prisma.candidateJob.findMany({
        where: {
          jobId: jobId,
          candidateId: {
            in: candidateIds
          },
          isActive: true,
          candidate: {
            isActive: true
          }
        },
        include: {
          candidate: true
        }
      });
  
      // All candidateJobs here will have active candidates due to the where clause
      const validCandidateJobs = candidateJobs;
  
      if (validCandidateJobs.length === 0) {
         errorResponse(res, {}, {}, 'No active candidate applications found for the specified job and candidates', 404);
         return
      }
  
      // Check for candidates who already have test links or completed tests
      const candidatesWithExistingTests = validCandidateJobs.filter(cj => cj.testLink !== null);
      const candidatesWithCompletedTests = validCandidateJobs.filter(cj => cj.testCompletedAt !== null);
  
      // Only process candidates who don't have test links yet
      const candidatesToProcess = validCandidateJobs.filter(cj => 
        cj.testLink === null && 
        cj.testCompletedAt === null &&
        !['Test Sent', 'Test Completed', 'Test In Progress'].includes(cj.status)
      );
  
      if (candidatesToProcess.length === 0) {
         errorResponse(res, {}, {}, 'All specified candidates already have tests assigned or completed', 400);
         return
      }
  
      const results = [];
      const errors = [];
      const warnings = [];
      const testExpirationDays = 4; // Test expires in 4 days
      const expiresAt = new Date(Date.now() + testExpirationDays * 24 * 60 * 60 * 1000);
  
      // Add warnings for candidates with existing tests
      if (candidatesWithExistingTests.length > 0) {
        warnings.push({
          type: 'existing_tests',
          message: `${candidatesWithExistingTests.length} candidates already have test links assigned`,
          candidates: candidatesWithExistingTests.map(cj => ({
            candidateId: cj.candidateId,
            candidateName: `${cj.candidate.firstName} ${cj.candidate.lastName}`,
            status: cj.status,
            testSentAt: cj.testSentAt
          }))
        });
      }
  
      if (candidatesWithCompletedTests.length > 0) {
        warnings.push({
          type: 'completed_tests',
          message: `${candidatesWithCompletedTests.length} candidates have already completed tests`,
          candidates: candidatesWithCompletedTests.map(cj => ({
            candidateId: cj.candidateId,
            candidateName: `${cj.candidate.firstName} ${cj.candidate.lastName}`,
            testCompletedAt: cj.testCompletedAt
          }))
        });
      }
  
      // Prepare candidate IDs for email service
      const candidateIdsForEmail = candidatesToProcess.map(cj => cj.candidateId);
  
      try {
        // Call email service with the exact payload format
        await sendEmailViaService(jobId, userId, candidateIdsForEmail);
  
        // If email service succeeds, update database for all processed candidates
        for (const candidateJob of candidatesToProcess) {
          try {
            const testLink = uuid();
  
            // Update candidate job with test information
            await prisma.candidateJob.update({
              where: { id: candidateJob.id },
              data: {
                testLink: testLink,
                testSentAt: new Date(),
                status: 'Test Sent',
                updatedAt: new Date()
              }
            });
  
            results.push({
              candidateId: candidateJob.candidateId,
              candidateName: `${candidateJob.candidate.firstName} ${candidateJob.candidate.lastName}`,
              email: candidateJob.candidate.email,
              testLink: `https://smart-hiring.com/test/${testLink}`,
              status: 'success',
              sentAt: new Date().toISOString()
            });
  
          } catch (candidateError) {
            console.error(`Error updating candidate ${candidateJob.candidateId}:`, candidateError);
            errors.push({
              candidateId: candidateJob.candidateId,
              candidateName: `${candidateJob.candidate.firstName} ${candidateJob.candidate.lastName}`,
              error: candidateError instanceof Error ? candidateError.message : 'Database update failed'
            });
          }
        }
  
      } catch (emailError) {
        console.error('Email service failed:', emailError);
         errorResponse(res, {}, emailError, 'Failed to send emails via email service', 500);
         return
      }
  
      // Check for candidates that weren't found or were inactive
      const processedCandidateIds = validCandidateJobs.map(cj => cj.candidateId);
      const notFoundCandidates = candidateIds.filter(id => !processedCandidateIds.includes(id));
      
      for (const candidateId of notFoundCandidates) {
        // Check if candidate exists but is inactive or not applied for job
        const candidateExists = await prisma.candidate.findUnique({
          where: { id: candidateId }
        });
  
        if (!candidateExists) {
          errors.push({
            candidateId,
            error: 'Candidate not found'
          });
        } else if (!candidateExists.isActive) {
          errors.push({
            candidateId,
            error: 'Candidate is inactive'
          });
        } else {
          errors.push({
            candidateId,
            error: 'Candidate not applied for this job or application is inactive'
          });
        }
      }
  
      const responseData = {
        jobId,
        jobTitle: job.jobRole.name,
        jobStatus: job.currentStatus?.status,
        totalRequested: candidateIds.length,
        successful: results.length,
        failed: errors.length,
        warnings: warnings.length,
        testExpiresAt: expiresAt.toISOString(),
        results,
        errors: errors.length > 0 ? errors : undefined,
        // warnings: warnings.length > 0 ? warnings : undefined
      };
  
      if (results.length === 0) {
         errorResponse(res, responseData, {}, 'Failed to send test to any candidates', 400);
         return
      }
  
      if (errors.length > 0 || warnings.length > 0) {
        const message = `Test sent to ${results.length} candidates` + 
          (errors.length > 0 ? ` with ${errors.length} failures` : '') +
          (warnings.length > 0 ? ` and ${warnings.length} warnings` : '');
         successResponse(res, responseData, {}, message, 207);
         return
      }
  
       successResponse(res, responseData, {}, 
        `Test successfully sent to all ${results.length} candidates`, 200);
        return
  
    } catch (error) {
      console.error('Error in sendTestToSelectedCandidates:', error);
       errorResponse(res, {}, error, 'Failed to send test to candidates');
       return
    }
  };
  
  // Additional utility function to check test status
  export const getTestStatus = async (req: Request, res: Response) => {
    try {
      const { jobId } = req.params;
      const { candidateIds } = req.query;
  
      if (!jobId) {
         errorResponse(res, {}, {}, 'Job ID is required', 400);
         return
      }
  
      let whereClause: any = {
        jobId: jobId,
        isActive: true
      };
  
      if (candidateIds) {
        const candidateIdArray = Array.isArray(candidateIds) 
          ? candidateIds as string[]
          : (candidateIds as string).split(',');
        
        whereClause.candidateId = {
          in: candidateIdArray
        };
      }
  
      const candidateJobs = await prisma.candidateJob.findMany({
        where: whereClause,
        include: {
          candidate: true
        },
        orderBy: {
          updatedAt: 'desc'
        }
      });
  
      const statusData = candidateJobs.map(cj => ({
        candidateId: cj.candidateId,
        candidateName: `${cj.candidate.firstName} ${cj.candidate.lastName}`,
        email: cj.candidate.email,
        status: cj.status,
        testSentAt: cj.testSentAt,
        testCompletedAt: cj.testCompletedAt,
        testLink: cj.testLink ? `https://smart-hiring.com/test/${cj.testLink}` : null,
        hasTestLink: !!cj.testLink
      }));
  
       successResponse(res, { candidateTestStatus: statusData }, {}, 
        `Retrieved test status for ${statusData.length} candidates`);
        return
  
    } catch (error) {
      console.error('Error in getTestStatus:', error);
       errorResponse(res, {}, error, 'Failed to retrieve test status');
       return
    }
  };