import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { successResponse, errorResponse } from '../utils/response';
import path from 'path';
import fs from 'fs';

// CREATE
export const createJob = async (req: Request, res: Response) => {
  try {
    const job = await prisma.job.create({
      data: req.body,
      include: { jobRole: true, country: true, jobType: true, project: true }
    });
    successResponse(res, job, {}, 'Job created successfully', 201);
  } catch (error) {
    console.log(error)
    errorResponse(res, {}, error, 'Failed to create job', 500);
  }
};

// READ ALL
export const getAllJobs = async (req: Request, res: Response) => {
  try {
    const {
      page = '1',
      limit = '10',
      search = '',
      sortBy = 'createdAt',
      order = 'desc',
    } = req.query;

    const pageNumber = parseInt(page as string);
    const pageSize = parseInt(limit as string);
    const skip = (pageNumber - 1) * pageSize;

    const whereClause: any = {};

    if (search) {
      whereClause.OR = [
        { description: { contains: search as string, mode: 'insensitive' } },
        { title: { contains: search as string, mode: 'insensitive' } }, // add this if your model has title
      ];
    }

    const [jobs, total] = await Promise.all([
      prisma.job.findMany({
        skip,
        take: pageSize,
        orderBy: {
          [sortBy as string]: order as 'asc' | 'desc',
        },
        where: whereClause,
        include: {
          jobRole: true,
          country: true,
          jobType: true,
          project: true,
        },
      }),
      prisma.job.count({ where: whereClause }),
    ]);

    successResponse(res, {
      page: pageNumber,
      totalPages: Math.ceil(total / pageSize),
      totalItems: total,
      jobs,
    }, {}, 'Jobs fetched', 200);
  } catch (error) {
    console.error('Error fetching jobs:', error);
    errorResponse(res, error, 'Failed to fetch jobs');
  }
};

// READ ONE
export const getJobById = async (req: Request, res: Response) => {
  try {
    const job = await prisma.job.findUnique({
      where: { id: parseInt(req.params.id) },
      include: { jobRole: true, country: true, jobType: true, project: true }
    });
    if (!job) {
      errorResponse(res, {}, {}, 'Job not found', 404);
      return;
    }
    successResponse(res, job);
  } catch (error) {
    errorResponse(res, {}, error, 'Something Went Wrong!', 500);
  }
};

// UPDATE
export const updateJob = async (req: Request, res: Response) => {
  try {
    const job = await prisma.job.update({
      where: { id: parseInt(req.params.id) },
      data: req.body,
      include: { jobRole: true, country: true, jobType: true, project: true }
    });
    successResponse(res, job, {}, 'Job updated', 200);
  } catch (error) {
    errorResponse(res, {}, error, 'Failed to update job', 500);
  }
};

// DELETE
export const deleteJob = async (req: Request, res: Response) => {
  try {
    await prisma.job.delete({ where: { id: parseInt(req.params.id) } });
    successResponse(res, {}, {}, 'Job deleted', 200);
  } catch (error) {
    errorResponse(res, {}, error, 'Failed to delete job', 500);
  }
};

// Uplaod Job Description
export const uploadJobDescriptions = async (req: Request, res: Response) => {
  try {
    const jobId = req.params.jobId;
    const files = req.files as Express.Multer.File[];

    if (!files || files.length === 0) {
      errorResponse(res, {}, {}, 'No JD files uploaded', 400);
      return
    }

    // Ensure job exists
    const job = await prisma.job.findUnique({ where: { id: jobId } });
    if (!job) {
      errorResponse(res, {}, {}, 'Job not found', 404);
      return
    }

    const relativePaths = files.map(file => {
      const relativePath = path.join('uploads', 'JobDescriptions', jobId, file.filename);
      return relativePath.replace(/\\/g, '/'); // ensure forward slashes

    });

    // Append to existing descriptionUrl list
    await prisma.job.update({
      where: { id: jobId },
      data: {
        descriptionUrl: {
          push: relativePaths,
        },
      },
    });

    successResponse(res, { jobId, jdUrls: relativePaths }, {}, 'Job Descriptions uploaded successfully');
    return;
  } catch (error) {
    console.log(error)
    errorResponse(res, {}, error, 'Upload failed');
    return;
  }
};

// Delete Job Description
export const deleteJobDescription = async (req: Request, res: Response) => {
  try {
    const { jobId } = req.params;
    const { filename } = req.body;

    if (!filename) {
      errorResponse(res, {}, {}, 'Filename is required', 400);
      return;
    }

    // Get the job
    const job = await prisma.job.findUnique({ where: { id: jobId } });

    if (!job) {
      errorResponse(res, {}, {}, 'Job not found', 404);
      return;
    }

    const fullPath = path.join(__dirname, '../uploads/JobDescription', jobId, filename);
    const relativePath = path.join('uploads', 'JobDescription', jobId, filename).replace(/\\/g, '/');

    if (!job.descriptionUrl.includes(relativePath)) {
      errorResponse(res, {}, {}, 'File not associated with this job', 400);
      return;
    }

    // Delete file from filesystem
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }

    // Remove path from descriptionUrl array
    const updatedUrls = job.descriptionUrl.filter((url: any) => url !== relativePath);

    await prisma.job.update({
      where: { id: jobId },
      data: {
        descriptionUrl: updatedUrls,
      },
    });

    successResponse(res, {}, 'Job Description deleted successfully');
  } catch (error) {
    errorResponse(res, error, 'Failed to delete JD file');
  }
};