// controllers/reportController.ts
import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { successResponse, errorResponse } from '../utils/response';

export const getHiringStats = async (_req: Request, res: Response): Promise<void> => {
  try {
    const [totalCandidates, totalCompletedTests, totalOpenJobs] = await Promise.all([
      prisma.candidate.count(),
      prisma.test.count({ where: { status: 'completed' } }),
      prisma.job.count({ where: { status: 'open' } }),
    ]);

    successResponse(res, {
      candidates: totalCandidates,
      completedTests: totalCompletedTests,
      openJobs: totalOpenJobs,
    }, 'Hiring stats fetched successfully');
  } catch (error) {
    errorResponse(res, error, 'Failed to fetch hiring stats');
  }
};
