import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { successResponse, errorResponse } from '../utils/response';
import { Parser } from 'json2csv';

export const getAllCandidates = async (req: Request, res: Response) => {
    try {
      const {
        page = '1',
        limit = '10',
        search = '',
        jobId,
        countryId,
        projectId,
        skills,
        sortBy = 'createdAt',
        order = 'desc'
      } = req.query;
  
      const pageNumber = parseInt(page as string);
      const pageSize = parseInt(limit as string);
      const skip = (pageNumber - 1) * pageSize;
  
      const whereClause: any = {
        isActive: true,
      };
  
      if (search) {
        whereClause.OR = [
          { firstName: { contains: search as string, mode: 'insensitive' } },
          { lastName: { contains: search as string, mode: 'insensitive' } },
          { email: { contains: search as string, mode: 'insensitive' } },
        ];
      }
  
      if (jobId) whereClause.jobId = jobId;
      if (countryId) whereClause.job = { countryId: countryId as string };
      if (projectId) whereClause.job = { ...whereClause.job, projectId: projectId as string };
      if (skills) whereClause.skills = { hasSome: (skills as string).split(',') };
  
      const [candidates, total] = await Promise.all([
        prisma.candidate.findMany({
          skip,
          take: pageSize,
          orderBy: { [sortBy as string]: order as 'asc' | 'desc' },
          where: whereClause,
          include: {
            job: {
              select: {
                id: true,
                description: true,
                jobRole: true,
                jobType: true,
                country: true,
                project: true,
              },
            },
          },
        }),
        prisma.candidate.count({ where: whereClause }),
      ]);
  
      successResponse(res, {
        page: pageNumber,
        totalPages: Math.ceil(total / pageSize),
        totalItems: total,
        candidates,
      });
    } catch (error) {
      errorResponse(res, error, 'Failed to fetch candidates');
    }
  };


  // Export to CSV
  export const exportCandidatesCsv = async (req: Request, res: Response) => {
    try {
      const candidates = await prisma.candidate.findMany({
        include: { job: true },
      });
  
      const fields = ['firstName', 'lastName', 'email', 'phone', 'skills', 'resumeUrl'];
      const parser = new Parser({ fields });
      const csv = parser.parse(candidates);
  
      res.header('Content-Type', 'text/csv');
      res.attachment('candidates.csv');
      res.send(csv);
      return;
    } catch (error) {
      errorResponse(res, error, 'CSV export failed');
    }
  };