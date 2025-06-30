// controllers/resumeController.ts
import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { successResponse, errorResponse } from '../utils/response';

export const uploadCandidate = async (req: Request, res: Response) => {
  try {
    const {
      firstName,
      lastName,
      email,
      phone,
      skills,
      resumeUrl,
      jobId,
    } = req.body;

    const candidate = await prisma.candidate.create({
      data: {
        firstName,
        lastName,
        email,
        phone,
        skills,
        resumeUrl,
        job: {
          connect: { id: jobId },
        },
      },
    });

    successResponse(res, candidate, 'Candidate uploaded successfully');
  } catch (error) {
    errorResponse(res, error, 'Failed to upload candidate');
  }
};

export const bulkUploadCandidates = async (req: Request, res: Response) => {
    try {
        const files = req.files as Express.Multer.File[];
    
        if (!files || files.length === 0) {
            errorResponse(res, {}, {}, 'No files uploaded', 400);
        }
    
        const uploadedFiles = files.map((file) => ({
          originalName: file.originalname,
          fileName: file.filename,
          path: `/uploads/${file.filename}`, // relative path
        }));
    
        successResponse(res, uploadedFiles, 'Resumes uploaded successfully');
      } catch (error) {
        errorResponse(res, error, 'Upload failed');
      }
};
