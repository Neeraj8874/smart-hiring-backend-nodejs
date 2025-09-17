import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';

interface RequestBody {
  candidate_id?: string;
};

function getStageFromStatus(status?: string | null): string | null {
  if (!status) return null;
  const s = status.toUpperCase();

  switch (s) {
    case 'APPLIED':
      return 'Pre Screening';
    case 'TEST_SENT':
      return 'Initial Assessment';
    case 'TEST_COMPLETED':
      return 'Assessment Completed';
    case 'OFFER_SENT':
      return 'Offer Letter Sent';
    default:
      return 'Unknown';
  }
}

export const getCandidateJobsByCandidateId = async (req: Request, res: Response) => {
  try {
    const body = req.body as RequestBody;
    const candidateId = body.candidate_id;

    if (!candidateId) {
      errorResponse(res, {}, {}, 'candidate_id is required in request body', HTTP_STATUS.BAD_REQUEST ?? 400);
      return;
    }

    const candidateJobs = await prisma.candidateJob.findMany({
      where: {
        candidateId,
        isActive: true,
      },
      include: {
        job: {
          select: {
            id: true,
            jobId: true,
            jobSummary: true,
            jobRole: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        currentStatus: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    // const results = candidateJobs.map((cj) => (
      
    //   return {
      
    //   candidateJobId: cj.id,
    //   jobDbId: cj.job?.id ?? null,
    //   jobExternalId: cj.job?.jobId ?? null,
    //   jobSummary: cj.job?.jobSummary ?? null,
    //   jobRole: cj.job?.jobRole?.name ?? null,
    //   currentStatus: cj.currentStatus?.status ?? null,
    //   candidateJobUpdatedAt: cj.updatedAt,
    // }));

    const results = candidateJobs.map((cj) => {
      const currentStatusValue = cj.currentStatus?.status ?? null;
      const stage = getStageFromStatus(currentStatusValue);
      return {
        candidateJobId: cj.id,
        jobDbId: cj.job?.id ?? null,
        jobExternalId: cj.job?.jobId ?? null,
        jobSummary: cj.job?.jobSummary ?? null,
        jobRole: cj.job?.jobRole?.name ?? null,
        currentStatus: currentStatusValue,
        stage,
        candidateJobUpdatedAt: cj.updatedAt,
      };
    });

    successResponse(
      res,
      { candidateId, jobs: results },
      {},
      results.length > 0 ? `Found ${results.length} job(s) for candidate` : 'No jobs found for candidate',
      HTTP_STATUS.OK ?? 200
    );
    return;
  } catch (err) {
    console.error('Error in getCandidateJobsByCandidateId:', err);
    errorResponse(
      res,
      {},
      err,
      'Failed to fetch jobs for candidate',
      (HTTP_STATUS.INTERNAL_SERVER_ERROR as number) ?? 500
    );
    return;
  }
};
