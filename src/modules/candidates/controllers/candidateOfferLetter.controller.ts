import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { errorResponse, successResponse } from '../../../utils/response';
import { uploadToS3 } from '../../../services/S3UploadService';
import fs from 'fs';

const prisma = new PrismaClient();

export const uploadSignedOfferLetters = async (req: Request, res: Response) => {
  try {
    const { candidateId } = req.params; // <-- fix here

    const file = req.file as Express.Multer.File;

    if (!file) {
       errorResponse(res, {}, {}, 'No files uploaded', HTTP_STATUS.BAD_REQUEST);
       return
    }

    // Check if candidate exists
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId }
    });

    if (!candidate) {
       errorResponse(res, {}, {}, 'Candidate not found', HTTP_STATUS.NOT_FOUND);
       return
    }

    // Read file from disk storage
    const fileBuffer = fs.readFileSync(file.path);

    // Generate a meaningful filename for S3
    const fileName = `signed-offer-letter-${candidate.firstName}-${candidate.lastName}-${Date.now()}.pdf`;

    // Upload to S3
    const { url } = await uploadToS3({
      buffer: fileBuffer,
      keyPrefix: 'signed-offer-letters/',
      fileName,
      contentType: 'application/pdf'
    });

    // Update candidate with signed offer letter URL
    const updatedCandidate = await prisma.candidate.update({
      where: { id: candidateId },
      data: {
        offerLetterUrl: url,
        updatedAt: new Date()
      }
    });

    const responseData = {
      candidateId: updatedCandidate.id,
      offerLetterUrl: updatedCandidate.offerLetterUrl,
      uploadedAt: updatedCandidate.updatedAt
    };

    // Clean up local file after S3 upload
    fs.unlinkSync(file.path);

    return successResponse(
      res,
      responseData,
      {},
      'Signed offer letter uploaded successfully',
      HTTP_STATUS.OK
    );

  } catch (error) {
    console.error('Error uploading signed offer letter:', error);

    // Clean up local file on error
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    if (error instanceof Error && error.message.includes('Only PDF files')) {
      return errorResponse(
        res,
        {},
        {},
        error.message,
        HTTP_STATUS.BAD_REQUEST
      );
    }

    return errorResponse(
      res,
      {},
      {},
      'Failed to upload signed offer letter',
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
};