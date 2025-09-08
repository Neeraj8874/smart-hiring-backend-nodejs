import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { errorResponse, successResponse } from '../../../utils/response';
import { uploadToS3 } from '../../../services/S3UploadService';
import fs from 'fs';

const prisma = new PrismaClient();

export const uploadSignedOfferLetters = async (req: Request, res: Response) => {
  try {
    const { candidateId } = req.params; // <-- using candidateId now
    const file = req.file as Express.Multer.File;

    if (!file) {
       errorResponse(res, {}, {}, 'No files uploaded', HTTP_STATUS.BAD_REQUEST);
       return
    }

    // Find candidate job for this candidate
    const candidateJob = await prisma.candidateJob.findFirst({
      where: {
        candidateId,
        isActive: true, // assuming you only want the active job application
      },
      include: { candidate: true, job: true },
    });

    if (!candidateJob) {
       errorResponse(res, {}, {}, 'Active Candidate Job not found', HTTP_STATUS.NOT_FOUND);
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