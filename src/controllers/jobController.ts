import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { successResponse, errorResponse } from '../utils/response';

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
    const jobs = await prisma.job.findMany({
      include: { jobRole: true, country: true, jobType: true, project: true }
    });
    successResponse(res, jobs, {}, 'Jobs fetched', 200);
  } catch (error) {
    errorResponse(res, error);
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
