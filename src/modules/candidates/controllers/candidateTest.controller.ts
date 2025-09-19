import { Request, Response } from 'express';
import { v4 as uuid } from 'uuid';
import { PrismaClient } from '@prisma/client';
import { HTTP_STATUS } from "../../../constants/statusCodes";
// import { HTTP_STATUS } from "./../../constants/statusCodes";
import { errorResponse, successResponse } from '../../../utils/response';

const prisma = new PrismaClient();

type CandidateEmailPayload = {
  candidateId: string;
  email: string;
  testLink: string;
};
// Email service function using the provided API
const sendEmailViaService = async (
  jobId: string,
  userId: string,
  candidateIdsOrPayloads: string[] | CandidateEmailPayload[]
) => {
  try {
    if (!Array.isArray(candidateIdsOrPayloads) || candidateIdsOrPayloads.length === 0) {
      // nothing to send
      return { success: true, message: 'no candidates to email' };
    }

    // detect whether it's string[] or object[]
    const first = candidateIdsOrPayloads[0] as any;
    const isStringArray = typeof first === 'string';

    // Build body according to what Email Service expects
    // - If old Email Service expects { jobId, userId, candidateIds: string[] } -> keep that
    // - If new Email Service can accept { jobId, userId, candidates: CandidateEmailPayload[] } -> use that
    const body =
      isStringArray
        ? { jobId, userId, candidateIds: candidateIdsOrPayloads }
        : { jobId, userId, candidates: candidateIdsOrPayloads };

    const response = await fetch('http://44.222.228.28/api/email/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // add Authorization header if your email service expects it:
        // ...(process.env.BACKEND_SVC_TOKEN ? { Authorization: `Bearer ${process.env.BACKEND_SVC_TOKEN}` } : {}),
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(`Email service error: ${response.status} - ${errorData.message || 'Unknown error'}`);
    }

    const result = await response.json().catch(() => ({}));
    console.log('Email service response:', result);
    return result;
  } catch (error) {
    console.error('Error calling email service:', error);
    throw error;
  }
};

// Interface for the request payload
interface JobTestRequest {
  jobId: string;
  userId: string;
  candidateIds: string[];
}

export const sendTestLinksToMultipleCandidates = async (req: Request, res: Response) => {
  try {
    const jobRequests: JobTestRequest[] = req.body;

    // Validation
    if (!Array.isArray(jobRequests) || jobRequests.length === 0) {
      errorResponse(res, {}, {}, 'Request body must be a non-empty array of job requests', 400);
      return
    }

    // Validate each job request
    for (let i = 0; i < jobRequests.length; i++) {
      const jobRequest = jobRequests[i];

      if (!jobRequest.jobId) {
        errorResponse(res, {}, {}, `Job ID is required for request at index ${i}`, 400);
        return
      }

      if (!jobRequest.userId) {
        errorResponse(res, {}, {}, `User ID is required for request at index ${i}`, 400);
        return
      }

      if (!jobRequest.candidateIds || !Array.isArray(jobRequest.candidateIds) || jobRequest.candidateIds.length === 0) {
        errorResponse(res, {}, {}, `Candidate IDs array is required and cannot be empty for request at index ${i}`, 400);
        return
      }
    }

    const jobResults = [];
    const globalErrors = [];
    let totalSuccessful = 0;
    let totalFailed = 0;
    let totalWarnings = 0;
    const testExpirationDays = 4;
    const expiresAt = new Date(Date.now() + testExpirationDays * 24 * 60 * 60 * 1000);

    // Process each job request
    for (const jobRequest of jobRequests) {
      try {
        const jobResult = await processSingleJobRequest(jobRequest, expiresAt);
        jobResults.push(jobResult);

        totalSuccessful += jobResult.successful;
        totalFailed += jobResult.failed;
        totalWarnings += jobResult.warnings || 0;
      } catch (jobError) {
        console.error(`Error processing job ${jobRequest.jobId}:`, jobError);

        const errorResult = {
          jobId: jobRequest.jobId,
          userId: jobRequest.userId,
          jobTitle: 'Unknown',
          jobStatus: 'Unknown',
          totalRequested: jobRequest.candidateIds.length,
          successful: 0,
          failed: jobRequest.candidateIds.length,
          warnings: 0,
          testExpiresAt: expiresAt.toISOString(),
          results: [],
          errors: [{
            type: 'job_processing_error',
            message: jobError instanceof Error ? jobError.message : 'Failed to process job request'
          }]
        };

        jobResults.push(errorResult);
        totalFailed += jobRequest.candidateIds.length;
      }
    }

    const responseData = {
      totalJobs: jobRequests.length,
      totalCandidates: jobRequests.reduce((sum, req) => sum + req.candidateIds.length, 0),
      totalSuccessful,
      totalFailed,
      totalWarnings,
      testExpiresAt: expiresAt.toISOString(),
      jobResults,
      summary: {
        successfulJobs: jobResults.filter(r => r.successful > 0).length,
        failedJobs: jobResults.filter(r => r.successful === 0).length,
        partialSuccessJobs: jobResults.filter(r => r.successful > 0 && r.failed > 0).length
      }
    };

    if (totalSuccessful === 0) {
      errorResponse(res, responseData, {}, 'Failed to send test to any candidates across all jobs', 400);
      return
    }

    if (totalFailed > 0 || totalWarnings > 0) {
      const message = `Test sent to ${totalSuccessful} candidates across ${jobResults.length} jobs` +
        (totalFailed > 0 ? ` with ${totalFailed} failures` : '') +
        (totalWarnings > 0 ? ` and ${totalWarnings} warnings` : '');
      successResponse(res, responseData, {}, message, 207);
      return
    }

    successResponse(res, responseData, {},
      `Test successfully sent to all ${totalSuccessful} candidates across ${jobResults.length} jobs`, 200);
    return

  } catch (error) {
    console.error('Error in sendTestLinksToMultipleCandidates:', error);
    errorResponse(res, {}, error, 'Failed to process test sending request');
    return
  }
};

// Helper function to process a single job request
export async function processSingleJobRequest(jobRequest: JobTestRequest, expiresAt: Date) {
  const { jobId, userId, candidateIds } = jobRequest;

  // 1) basic validations & job fetch
  const job = await prisma.job.findFirst({
    where: { id: jobId, isActive: true },
    include: { jobRole: true, customer: true, currentStatus: true },
  });
  if (!job) throw new Error('Job not found or inactive');
  if (!job.isTestRequired) throw new Error('Test is not required for this job');
  if (job.currentStatus?.status !== 'OPEN') throw new Error('Test can only be sent for jobs with OPEN status');

  const user = await prisma.user.findFirst({ where: { id: userId, isActive: true } });
  if (!user) throw new Error('User not found or inactive');

  // 2) candidateJobs fetch
  const candidateJobs = await prisma.candidateJob.findMany({
    where: {
      jobId,
      candidateId: { in: candidateIds },
      isActive: true,
      candidate: { isActive: true },
    },
    include: {
      candidate: true,
      currentStatus: {
        select: { id: true, status: true, createdAt: true },
      },
    },
  });

  if (!candidateJobs || candidateJobs.length === 0) {
    throw new Error('No active candidate applications found for the specified job and candidates');
  }

  const validCandidateJobs = candidateJobs;
  const candidatesWithExistingTests = validCandidateJobs.filter(cj => cj.testLink !== null);
  const candidatesWithCompletedTests = validCandidateJobs.filter(cj => cj.testCompletedAt !== null);
  const candidatesToProcess = validCandidateJobs.filter(
    cj =>
      cj.testLink === null &&
      cj.testCompletedAt === null &&
      !['TEST_SENT', 'TEST_COMPLETED', 'TEST_IN_PROGRESS'].includes(cj.currentStatus?.status || 'APPLIED')
  );

  if (candidatesToProcess.length === 0) {
    throw new Error('All specified candidates already have tests assigned or completed');
  }

  // prepare result containers
  const results: any[] = [];
  const errors: any[] = [];
  const warnings: any[] = [];

  if (candidatesWithExistingTests.length > 0) {
    warnings.push({
      type: 'existing_tests',
      message: `${candidatesWithExistingTests.length} candidates already have test links assigned`,
      candidates: candidatesWithExistingTests.map(cj => ({
        candidateId: cj.candidateId,
        candidateName: `${cj.candidate.firstName} ${cj.candidate.lastName}`,
        status: cj.currentStatus?.status || 'APPLIED',
        testSentAt: cj.testSentAt,
      })),
    });
  }
  if (candidatesWithCompletedTests.length > 0) {
    warnings.push({
      type: 'completed_tests',
      message: `${candidatesWithCompletedTests.length} candidates have already completed tests`,
      candidates: candidatesWithCompletedTests.map(cj => ({
        candidateId: cj.candidateId,
        candidateName: `${cj.candidate.firstName} ${cj.candidate.lastName}`,
        testCompletedAt: cj.testCompletedAt,
      })),
    });
  }

  // 3) find mapped assessment for this job role
  const mapping = await prisma.jobRoleAssessmentMapping.findUnique({
    where: { jobRoleId: job.jobRoleId },
  });
  if (!mapping || !mapping.mettlAssessmentId) {
    throw new Error('No Mettl assessment mapping found for this job role');
  }

  // 4) call Email Service combined endpoint: create schedule + register candidates
  const emailSvcUrl = process.env.EMAIL_SVC_URL;
  if (!emailSvcUrl) throw new Error('EMAIL_SVC_URL is not configured');

  // Build candidate registration payload rows (extra.Reference Id = candidateJob.id)
  const regCandidates = candidatesToProcess.map(cj => ({
    firstName: cj.candidate.firstName || 'Candidate',
    lastName: cj.candidate.lastName || undefined,
    email: cj.candidate.email,
    phone: (cj.candidate as any).phone || undefined,
    extra: { candidateJobId: cj.id, jobId: jobId },
  }));

  // Call the Email Service single endpoint which must: create schedule, register candidates, and return registeredCandidates
  const combinedResp = await fetch(`${emailSvcUrl}/api/mettl/schedules-with-registrations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      assessmentId: mapping.mettlAssessmentId,
      scheduleOptions: {
        name: `JOB-${job.jobId ?? job.id}-${Date.now()}`,
        sourceApp: process.env.METTL_SOURCE_APP || 'Smart-Hiring',
        access: { type: 'ByInvitation' }, // ByInvitation recommended for per-candidate links
        scheduleType: 'AlwaysOn',
        ...(process.env.METTL_HOOK_START ? { testStartNotificationUrl: process.env.METTL_HOOK_START } : {}),
        ...(process.env.METTL_HOOK_FINISH ? { testFinishNotificationUrl: process.env.METTL_HOOK_FINISH } : {}),
        ...(process.env.METTL_HOOK_GRADED ? { testGradedNotificationUrl: process.env.METTL_HOOK_GRADED } : {}),
      },
      candidates: regCandidates,
      batchSize: 50,
    }),
  });

  if (!combinedResp.ok) {
    const txt = await combinedResp.text().catch(() => '');
    throw new Error(`Failed to create schedule+registrations via Email Service: HTTP ${combinedResp.status} ${txt}`);
  }

  const combinedJson = await combinedResp.json().catch(() => ({} as any));
  const combinedData = combinedJson?.data ?? combinedJson;

  // Expected fields in response
  const scheduleAccessKey = combinedData?.scheduleAccessKey ?? combinedData?.accessKey ?? null;
  const scheduleLink = combinedData?.scheduleLink ?? combinedData?.accessUrl ?? null;
  const registeredItems: any[] = combinedData?.registeredCandidates ?? combinedData?.registered ?? combinedData?.results ?? [];

  if (!scheduleAccessKey || !scheduleLink) {
    // Not fatal if email service returns partial result — surface error
    throw new Error(`Email Service did not return scheduleAccessKey/scheduleLink; response: ${JSON.stringify(combinedData).slice(0, 600)}`);
  }

  if (!Array.isArray(registeredItems) || registeredItems.length === 0) {
    // warn and fall back to schedule link for everyone if no per-candidate links were returned
    warnings.push({
      type: 'no_registrations',
      message: 'No registeredCandidates returned by Email Service; falling back to scheduleLink for all candidates',
      raw: combinedData,
    });
  }

  // 5) Normalize registrations and map by email (lowercase) and by reference id
  const regByEmail = new Map<string, any>();
  const regByReference = new Map<string, any>();

  for (const it of registeredItems) {
    const raw = it.raw ?? it;
    const email =
      (it.email || it['Email Address'] || it.candidateEmail || raw?.email || raw?.candidateEmail || '').toString().toLowerCase();
    const encryptedLink =
      it.encryptedLink ??
      it.encryptedUrl ??
      it.testLink ??
      it.accessUrl ??
      it.url ??
      raw?.encryptedUrl ??
      raw?.accessUrl ??
      raw?.encryptedLink ??
      null;
    const registrationId = it.registrationId ?? it.candidateId ?? it.id ?? raw?.registrationId ?? raw?.candidate_instance_id ?? null;
    // Attempt to capture reference id we sent in the registration row (Mettl might echo it)
    const candidateReference =
      it['Reference Id'] ?? it.referenceId ?? it.candidateReference ?? raw?.['Reference Id'] ?? raw?.referenceId ?? raw?.ReferenceId ?? null;

    if (email) regByEmail.set(email, { encryptedLink, registrationId, raw, candidateReference });
    if (candidateReference) regByReference.set(String(candidateReference), { encryptedLink, registrationId, raw, candidateReference });
  }

  // 6) Update DB per candidate: prefer encryptedLink > scheduleLink. create TEST_SENT status idempotently.
  for (const candidateJob of candidatesToProcess) {
    try {
      const emailLower = (candidateJob.candidate.email || '').toLowerCase();
      const byRef = regByReference.get(String(candidateJob.id));
      const byEmail = regByEmail.get(emailLower);
      const regRec = byRef ?? byEmail ?? null;

      const candidateSpecificLink = regRec?.encryptedLink ?? null;
      const linkToStore = candidateSpecificLink ?? scheduleLink;

      // Create status record only if current status isn't already TEST_SENT
      let newStatusId: string | undefined = undefined;
      if ((candidateJob.currentStatus?.status ?? '').toUpperCase() !== 'TEST_SENT') {
        const newStatus = await prisma.candidateJobStatus.create({
          data: {
            status: 'TEST_SENT',
            candidateJobId: candidateJob.id,
            createdById: userId,
            updatedById: userId,
          },
        });
        newStatusId = newStatus.id;
      }

      // Update candidateJob; if created newStatusId set it, else preserve existing currentStatusId
      await prisma.candidateJob.update({
        where: { id: candidateJob.id },
        data: {
          testLink: linkToStore,
          scheduleAccessKey: scheduleAccessKey,
          testSentAt: new Date(),
          currentStatusId: newStatusId ?? candidateJob.currentStatus?.id ?? undefined,
          updatedAt: new Date(),
        },
      });

      results.push({
        candidateId: candidateJob.candidateId,
        candidateName: `${candidateJob.candidate.firstName} ${candidateJob.candidate.lastName}`,
        email: candidateJob.candidate.email,
        testLink: linkToStore,
        scheduleAccessKey,
        status: 'success',
        sentAt: new Date().toISOString(),
        registrationId: regRec?.registrationId ?? null,
        usedEncryptedLink: !!candidateSpecificLink,
        rawRegistration: regRec?.raw ?? null,
      });
    } catch (candidateError) {
      console.error(`Error updating candidate ${candidateJob.candidateId}:`, candidateError);
      errors.push({
        candidateId: candidateJob.candidateId,
        candidateName: `${candidateJob.candidate.firstName} ${candidateJob.candidate.lastName}`,
        error: candidateError instanceof Error ? candidateError.message : 'Database update failed',
      });
    }
  }

  // 7) Trigger sending emails through Email Service with per-candidate payloads (so template uses candidate-specific link)
  try {
    const candidateEmailPayloads = results.map(r => ({ candidateId: r.candidateId, email: r.email, testLink: r.testLink }));
    if (candidateEmailPayloads.length) {
      // sendEmailViaService should accept array of { candidateId, email, testLink } and use testLink in template
      await sendEmailViaService(jobId, userId, candidateEmailPayloads);
    }
  } catch (sendErr) {
    console.error('sendEmailViaService failed after registrations:', sendErr);
    warnings.push({
      type: 'email_failed',
      message: 'Failed to trigger email service after registration',
      error: sendErr instanceof Error ? sendErr.message : String(sendErr),
    });
  }

  // 8) handle candidates not found/applied
  const processedCandidateIds = validCandidateJobs.map(cj => cj.candidateId);
  const notFoundCandidates = candidateIds.filter(id => !processedCandidateIds.includes(id));
  for (const candidateId of notFoundCandidates) {
    const candidateExists = await prisma.candidate.findUnique({ where: { id: candidateId } });
    if (!candidateExists) {
      errors.push({ candidateId, error: 'Candidate not found' });
    } else if (!candidateExists.isActive) {
      errors.push({ candidateId, error: 'Candidate is inactive' });
    } else {
      errors.push({ candidateId, error: 'Candidate not applied for this job or application is inactive' });
    }
  }

  // 9) Final response payload (same shape as your previous code)
  return {
    jobId,
    userId,
    jobTitle: job.jobRole.name,
    jobStatus: job.currentStatus?.status,
    totalRequested: candidateIds.length,
    successful: results.length,
    failed: errors.length,
    warnings: warnings.length,
    testExpiresAt: expiresAt.toISOString(),
    results,
    errors: errors.length > 0 ? errors : undefined,
  };
}

// Additional utility function to check test status for multiple jobs
export const getMultipleJobTestStatus = async (req: Request, res: Response) => {
  try {
    const { jobIds, candidateIds } = req.query;

    if (!jobIds) {
      errorResponse(res, {}, {}, 'Job IDs are required', 400);
      return
    }

    const jobIdArray = Array.isArray(jobIds)
      ? jobIds as string[]
      : (jobIds as string).split(',');

    let whereClause: any = {
      jobId: {
        in: jobIdArray
      },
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
        candidate: true,
        currentStatus: {
          select: {
            id: true,
            status: true,
            createdAt: true,
          },
        },
        job: {
          include: {
            jobRole: true
          }
        }
      },
      orderBy: {
        updatedAt: 'desc'
      }
    });

    // Group by job
    const jobStatusData = jobIdArray.map(jobId => {
      const jobCandidates = candidateJobs.filter(cj => cj.jobId === jobId);
      const jobInfo = jobCandidates[0]?.job;

      return {
        jobId,
        jobTitle: jobInfo?.jobRole?.name || 'Unknown',
        candidates: jobCandidates.map(cj => ({
          candidateId: cj.candidateId,
          candidateName: `${cj.candidate.firstName} ${cj.candidate.lastName}`,
          email: cj.candidate.email,
          status: cj.currentStatus?.status || 'APPLIED',
          testSentAt: cj.testSentAt,
          testCompletedAt: cj.testCompletedAt,
          testLink: cj.testLink ? `https://smart-hiring.com/test/${cj.testLink}` : null,
          hasTestLink: !!cj.testLink
        }))
      };
    });

    const totalCandidates = candidateJobs.length;

    successResponse(res, {
      jobs: jobStatusData,
      summary: {
        totalJobs: jobIdArray.length,
        totalCandidates,
        candidatesWithTests: candidateJobs.filter(cj => cj.testLink).length,
        completedTests: candidateJobs.filter(cj => cj.testCompletedAt).length
      }
    }, {}, `Retrieved test status for ${totalCandidates} candidates across ${jobIdArray.length} jobs`);
    return

  } catch (error) {
    console.error('Error in getMultipleJobTestStatus:', error);
    errorResponse(res, {}, error, 'Failed to retrieve test status');
    return
  }
};

// Keep the original single job function for backward compatibility
export const sendTestToSelectedCandidates = async (req: Request, res: Response) => {
  try {
    // Convert single job request to array format and call the new function
    const singleJobRequest = [req.body];
    req.body = singleJobRequest;

    return await sendTestLinksToMultipleCandidates(req, res);

  } catch (error) {
    console.error('Error in sendTestToSelectedCandidates:', error);
    errorResponse(res, {}, error, 'Failed to send test to candidates');
    return
  }
};

// Original status function (keeping for backward compatibility)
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
        candidate: true,
        currentStatus: {
          select: {
            id: true,
            status: true,
            createdAt: true,
          },
        },
      },
      orderBy: {
        updatedAt: 'desc'
      }
    });

    const statusData = candidateJobs.map(cj => ({
      candidateId: cj.candidateId,
      candidateName: `${cj.candidate.firstName} ${cj.candidate.lastName}`,
      email: cj.candidate.email,
      status: cj.currentStatus?.status || 'APPLIED',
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

export async function getCandidateMettlResultForJob(req: Request, res: Response) {
  try {
    const { candidate_id, job_id } = req.body || {};

    if (!candidate_id || !job_id) {
      errorResponse(
        res,
        {},
        {},
        "candidate_id and job_id are required",
        HTTP_STATUS.BAD_REQUEST
      );
      return
    }

    const cj = await prisma.candidateJob.findFirst({
      where: {
        candidateId: candidate_id,
        jobId: job_id,
        isActive: true,
        candidate: { isActive: true },
      },
      include: { candidate: true },
    });

    if (!cj) {
      errorResponse(
        res,
        {},
        {},
        "Active candidate application not found for the given job/candidate",
        HTTP_STATUS.NOT_FOUND
      );
      return
    }

    if (!cj.scheduleAccessKey) {
      errorResponse(
        res,
        {},
        {},
        "No schedule access key found for this candidate/job. Create a schedule first.",
        HTTP_STATUS.CONFLICT
      );
      return
    }

    const candidateEmail = cj.candidate.email;
    if (!candidateEmail) {
      errorResponse(
        res,
        {},
        {},
        "Candidate email is missing",
        HTTP_STATUS.BAD_REQUEST
      );
      return
    }

    const emailSvcUrl = process.env.EMAIL_SVC_URL;
    if (!emailSvcUrl) {
      errorResponse(
        res,
        {},
        {},
        "EMAIL_SVC_URL is not configured",
        HTTP_STATUS.INTERNAL_SERVER_ERROR
      );
      return
    }

    const url = `${emailSvcUrl}/api/mettl/schedules/${encodeURIComponent(
      cj.scheduleAccessKey
    )}/candidates/${encodeURIComponent(candidateEmail)}?rs=true`;

    const resp = await fetch(url, {
      method: "GET"
    });

    const payload = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const msg =
        (payload && (payload.error || payload.message)) ||
        `Emails Service error: HTTP ${resp.status}`;
      errorResponse(res, {}, {}, msg, HTTP_STATUS.BAD_GATEWAY);
      return
    }

    const normalized = payload.normalized;
    const reportData: {} = {
      'status': normalized.status,
      'score': normalized.score,
      'performance': normalized.performance,
      'maxScore': normalized.maxScore,
      'percentile': normalized.percentile,
      'pdfReport': normalized.pdfReport,
      'htmlReport': normalized.htmlReport
    }

    const testReport = await prisma.candidateTestReport.upsert({
      where: { candidateJobId: cj.id },
      create: {
        candidateJobId: cj.id,
        reportData: reportData,
        score: payload.normalized.score ?? null,
        passed: normalized.performance === "Pass" ? true : false,
        html_report_url: payload.normalized.htmlReport || null,
        pdf_report_url: payload.normalized.pdfReport || null,
      },
      update: {
        score: payload.normalized.score ?? null,
        passed: normalized.performance === "Pass" ? true : false,
        reportData: reportData,
        html_report_url: payload.normalized.htmlReport || null,
        pdf_report_url: payload.normalized.pdfReport || null,
      },
      include: { candidateJob: true },
    });

    successResponse(
      res,
      {
        candidateId: candidate_id,
        jobId: job_id,
        scheduleAccessKey: cj.scheduleAccessKey,
        email: candidateEmail,
        result: testReport.reportData ?? null,
        // raw: payload.raw ?? null,
      },
      {},
      "Candidate test result fetched",
      HTTP_STATUS.OK
    );
    return
  } catch (err: any) {
    console.error("getCandidateMettlResultForJob error:", err);
    errorResponse(
      res,
      {},
      { error: err?.message ?? String(err) },
      "Failed to fetch candidate result",
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
    return
  }
}