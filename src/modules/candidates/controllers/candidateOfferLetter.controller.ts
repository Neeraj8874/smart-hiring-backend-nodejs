import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { errorResponse, successResponse } from '../../../utils/response';
import { uploadToS3 } from '../../../services/S3UploadService';
import fs from 'fs';

const prisma = new PrismaClient();

// Helper function to update candidate job status to OFFER_ACCEPTED
const updateCandidateJobStatusToOfferAccepted = async (candidateJobId: string, userId: string) => {
  try {
    // Create new candidate job status
    const newCandidateJobStatus = await prisma.candidateJobStatus.create({
      data: {
        status: 'OFFER_ACCEPTED',
        candidateJobId: candidateJobId,
        createdById: userId,
        updatedById: userId,
      },
    });

    // Update candidate job's current status
    await prisma.candidateJob.update({
      where: { id: candidateJobId },
      data: {
        currentStatusId: newCandidateJobStatus.id,
      },
    });

    console.log(`✅ CandidateJob ${candidateJobId} status updated to OFFER_ACCEPTED`);
  } catch (statusError) {
    console.error('Error updating candidate job status:', statusError);
  }
};

export const uploadSignedOfferLetters = async (req: Request, res: Response) => {
  try {
    const { candidateId, jobId } = req.params;
    const file = req.file as Express.Multer.File;

    if (!file) {
       errorResponse(res, {}, {}, 'No files uploaded', HTTP_STATUS.BAD_REQUEST);
       return
    }

    if (!candidateId || !jobId) {
       errorResponse(res, {}, {}, 'Both candidateId and jobId are required', HTTP_STATUS.BAD_REQUEST);
       return
    }

    // Find candidate job for this specific candidate and job combination
    const candidateJob = await prisma.candidateJob.findFirst({
      where: {
        candidateId,
        jobId,
        isActive: true,
      },
      include: { candidate: true, job: true },
    });

    if (!candidateJob) {
       errorResponse(res, {}, {}, `Candidate Job not found for candidate ${candidateId} and job ${jobId}`, HTTP_STATUS.NOT_FOUND);
       return
    }

    // Read file from disk storage
    const fileBuffer = fs.readFileSync(file.path);

    // Generate a meaningful filename for S3
    const candidate = candidateJob.candidate;
    const fileName = `signed-offer-letter-${candidate.firstName}-${candidate.lastName}-${Date.now()}.pdf`;

    // Upload to S3
    const { url } = await uploadToS3({
      buffer: fileBuffer,
      keyPrefix: 'signed-offer-letters/',
      fileName,
      contentType: 'application/pdf',
    });

    // Create OfferLetter record
    const offerLetter = await prisma.offerLetter.create({
      data: {
        candidateJobId: candidateJob.id,
        offerLetterUrl: url,
      },
    });

    // Check if all required offer letters are uploaded for this job
    const job = candidateJob.job;
    const totalPositions = (job as any).totalPositions || 1;
    
    // Get current job status for debugging
    const jobWithStatus = await prisma.job.findUnique({
      where: { id: job.id },
      include: { currentStatus: true }
    });
    
    console.log(`Debug - Job ${job.jobId} current status:`, jobWithStatus?.currentStatus?.status);
    
    // Count how many offer letters have been uploaded for this job
    const uploadedOfferLettersCount = await prisma.offerLetter.count({
      where: {
        candidateJob: {
          jobId: job.id,
          isActive: true,
        },
      },
    });

    console.log(`Debug - Job ${job.jobId}: totalPositions=${totalPositions}, uploadedCount=${uploadedOfferLettersCount}`);

    // If all required offer letters are uploaded, close the job
    if (uploadedOfferLettersCount >= totalPositions) {
      // Check if job is already closed
      const currentStatus = jobWithStatus?.currentStatus?.status;
      if (currentStatus === 'CLOSED') {
        console.log(`Job ${job.jobId} is already closed - skipping auto-close`);
      } else {
      
      // Get the current user ID from the request
      const currentUserId = req.user?.id;
      
      console.log(`Debug - Current user ID: ${currentUserId}`);
      
      if (currentUserId) {
        try {
          // Create new job status as CLOSED
          const newJobStatus = await prisma.jobStatus.create({
            data: {
              status: 'CLOSED',
              jobId: job.id,
              createdById: currentUserId,
              updatedById: currentUserId,
            },
          });

          // Update job's current status
          await prisma.job.update({
            where: { id: job.id },
            data: {
              currentStatusId: newJobStatus.id,
            },
          });

          console.log(`✅ Job ${job.jobId} automatically closed - all ${totalPositions} offer letters uploaded`);
        } catch (statusError) {
          console.error('Error updating job status:', statusError);
        }
      } else {
        console.log('❌ No user ID found in request - cannot update job status');
      }
      }
    } else {
      console.log(`Job ${job.jobId} not closed yet - need ${totalPositions} offer letters, have ${uploadedOfferLettersCount}`);
    }

    // Update CandidateJob status to OFFER_ACCEPTED
    const currentUserId = req.user?.id;
    if (currentUserId) {
      await updateCandidateJobStatusToOfferAccepted(candidateJob.id, currentUserId);
    } else {
      console.log('❌ No user ID found - cannot update candidate job status');
    }

    const responseData = {
      id: offerLetter.id,
      candidateId: candidate.id,
      candidateJobId: offerLetter.candidateJobId,
      offerLetterUrl: offerLetter.offerLetterUrl,
      uploadedAt: offerLetter.createdAt,
    };

    // Clean up local file after S3 upload
    fs.unlinkSync(file.path);

    successResponse(
      res,
      responseData,
      {},
      'Signed offer letter uploaded successfully',
      HTTP_STATUS.OK
    );
    return;

  } catch (error) {
    console.error('Error uploading signed offer letter:', error);

    // Clean up local file on error
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    if (error instanceof Error && error.message.includes('Only PDF files')) {
      errorResponse(res, {}, {}, error.message, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    errorResponse(
      res,
      {},
      {},
      'Failed to upload signed offer letter',
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
    return;
  }
};

// Alternative function that accepts candidateJobId directly
export const uploadSignedOfferLettersByCandidateJobId = async (req: Request, res: Response) => {
  try {
    const { candidateJobId } = req.params;
    const file = req.file as Express.Multer.File;

    if (!file) {
       errorResponse(res, {}, {}, 'No files uploaded', HTTP_STATUS.BAD_REQUEST);
       return
    }

    if (!candidateJobId) {
       errorResponse(res, {}, {}, 'candidateJobId is required', HTTP_STATUS.BAD_REQUEST);
       return
    }

    // Find candidate job by candidateJobId
    const candidateJob = await prisma.candidateJob.findUnique({
      where: {
        id: candidateJobId,
        isActive: true,
      },
      include: { candidate: true, job: true },
    });

    if (!candidateJob) {
       errorResponse(res, {}, {}, `Candidate Job not found with ID ${candidateJobId}`, HTTP_STATUS.NOT_FOUND);
       return
    }

    // Read file from disk storage
    const fileBuffer = fs.readFileSync(file.path);

    // Generate a meaningful filename for S3
    const candidate = candidateJob.candidate;
    const fileName = `signed-offer-letter-${candidate.firstName}-${candidate.lastName}-${Date.now()}.pdf`;

    // Upload to S3
    const { url } = await uploadToS3({
      buffer: fileBuffer,
      keyPrefix: 'signed-offer-letters/',
      fileName,
      contentType: 'application/pdf',
    });

    // Create OfferLetter record
    const offerLetter = await prisma.offerLetter.create({
      data: {
        candidateJobId: candidateJob.id,
        offerLetterUrl: url,
      },
    });

    // Check if all required offer letters are uploaded for this job
    const job = candidateJob.job;
    const totalPositions = (job as any).totalPositions || 1;
    
    // Get current job status for debugging
    const jobWithStatus = await prisma.job.findUnique({
      where: { id: job.id },
      include: { currentStatus: true }
    });
    
    console.log(`Debug - Job ${job.jobId} current status:`, jobWithStatus?.currentStatus?.status);
    
    // Count how many offer letters have been uploaded for this job
    const uploadedOfferLettersCount = await prisma.offerLetter.count({
      where: {
        candidateJob: {
          jobId: job.id,
          isActive: true,
        },
      },
    });

    console.log(`Debug - Job ${job.jobId}: totalPositions=${totalPositions}, uploadedCount=${uploadedOfferLettersCount}`);

    // If all required offer letters are uploaded, close the job
    if (uploadedOfferLettersCount >= totalPositions) {
      // Check if job is already closed
      const currentStatus = jobWithStatus?.currentStatus?.status;
      if (currentStatus === 'CLOSED') {
        console.log(`Job ${job.jobId} is already closed - skipping auto-close`);
      } else {
      
      // Get the current user ID from the request
      const currentUserId = req.user?.id;
      
      console.log(`Debug - Current user ID: ${currentUserId}`);
      
      if (currentUserId) {
        try {
          // Create new job status as CLOSED
          const newJobStatus = await prisma.jobStatus.create({
            data: {
              status: 'CLOSED',
              jobId: job.id,
              createdById: currentUserId,
              updatedById: currentUserId,
            },
          });

          // Update job's current status
          await prisma.job.update({
            where: { id: job.id },
            data: {
              currentStatusId: newJobStatus.id,
            },
          });

          console.log(`✅ Job ${job.jobId} automatically closed - all ${totalPositions} offer letters uploaded`);
        } catch (statusError) {
          console.error('Error updating job status:', statusError);
        }
      } else {
        console.log('❌ No user ID found in request - cannot update job status');
      }
      }
    } else {
      console.log(`Job ${job.jobId} not closed yet - need ${totalPositions} offer letters, have ${uploadedOfferLettersCount}`);
    }

    // Update CandidateJob status to OFFER_ACCEPTED
    const currentUserId = req.user?.id;
    if (currentUserId) {
      await updateCandidateJobStatusToOfferAccepted(candidateJob.id, currentUserId);
    } else {
      console.log('❌ No user ID found - cannot update candidate job status');
    }

    const responseData = {
      id: offerLetter.id,
      candidateId: candidate.id,
      candidateJobId: offerLetter.candidateJobId,
      offerLetterUrl: offerLetter.offerLetterUrl,
      uploadedAt: offerLetter.createdAt,
    };

    // Clean up local file after S3 upload
    fs.unlinkSync(file.path);

    successResponse(
      res,
      responseData,
      {},
      'Signed offer letter uploaded successfully',
      HTTP_STATUS.OK
    );
    return;

  } catch (error) {
    console.error('Error uploading signed offer letter:', error);

    // Clean up local file on error
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    if (error instanceof Error && error.message.includes('Only PDF files')) {
      errorResponse(res, {}, {}, error.message, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    errorResponse(
      res,
      {},
      {},
      'Failed to upload signed offer letter',
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
    return;
  }
};