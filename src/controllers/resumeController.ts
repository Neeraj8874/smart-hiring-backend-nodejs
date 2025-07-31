// controllers/resumeController.ts
import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { successResponse, errorResponse } from '../utils/response';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { HTTP_STATUS } from '../constants/statusCodes';
import { JOB_MESSAGES } from '../constants/messages';
const FormData = require('form-data');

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

// Upload Resumes and Fetch Details
export const uploadResumes = async (req: Request, res: Response) => {
    try {
      const files = req.files as Express.Multer.File[];
      const { jobId } = req.body;
  
      if (!jobId) {
        errorResponse(res, {}, {}, 'jobId are required', HTTP_STATUS.BAD_REQUEST);
        return;
      }

        // ✅ Get Job Details for folder structure
      const job = await prisma.job.findUnique({
        where: { id: jobId },
        include: { country: true, project: true },
      });
  
      if (!job) { 
        errorResponse(res, {}, {}, JOB_MESSAGES.JOB_NOT_FOUND, HTTP_STATUS.NOT_FOUND)
        return;
      }

        const now = new Date();
        const year = now.getFullYear().toString();
        const month = `${now.getMonth() + 1}`.padStart(2, '0');
        const country = job.country.name.replace(/\s+/g, '_');
        const project = job.project.name.replace(/\s+/g, '_');

      
      const finalFolderPath = path.join(
        __dirname,
        '../../uploads/resumes',
        year,
        month,
        country,
        project
      );

        fs.mkdirSync(finalFolderPath, { recursive: true });
  
      const candidates: any[] = [];
  
      for (const file of files) {
  
        const targetPath = path.join(finalFolderPath, file.originalname);
        fs.renameSync(file.path, targetPath); // Move file from temp to final location
  
        // Send to Python microservice
        const form = new FormData();
        form.append('resume', fs.createReadStream(targetPath), file.originalname);
  
        const parsedResponse = await axios.post(
          'http://localhost:5000/parse-resume',
          form,
          { headers: form.getHeaders() }
        );
  
        const parsed = parsedResponse.data;
  
        if (parsed.status === 'success') {
          const { name, email, phone, skills } = parsed.data;
          const [firstName, ...rest] = name?.split(' ') ?? ['Unknown'];
          const lastName = rest.join(' ') || 'N/A';
  
          const candidate = await prisma.candidate.create({
            data: {
              firstName,
              lastName,
              email,
              phone,
              skills,
              resumeUrl: targetPath,
              job: {
                connect: {
                  id: jobId, // use jobId here
                },
              },
            },
          });
  
          candidates.push(candidate);
        } else {
          console.error(`Parsing failed for ${file.originalname}:`, parsed.message);
        }
      }

        successResponse(res, candidates, 'Resumes processed and candidates created');
        return
    } catch (error) {
      console.error('Upload failed:', error);
        errorResponse(res, error, 'Resume upload or parsing failed');
        return
    }
  };