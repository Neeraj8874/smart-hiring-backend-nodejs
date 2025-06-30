// controllers/testController.ts
import { Request, Response } from 'express';
import { v4 as uuid } from 'uuid';
import { prisma } from '../config/db';
import { successResponse, errorResponse } from '../utils/response';
import { sendMauticEmail } from '../services/emailService';

export const assignTest = async (req: Request, res: Response) => {
  try {
    const { candidateId } = req.body;

    if (!candidateId) {
      return errorResponse(res, {}, {}, 'Candidate ID is required', 400);
    }

    const testLink = uuid();
    const expiresAt = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000); // +4 days

    // Create test entry
    await prisma.test.create({
      data: {
        candidateId,
        testLink,
        expiresAt,
        status: 'pending', // assuming initial status
      },
    });

    // Fetch candidate info
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
    });

    if (!candidate) {
      return errorResponse(res, {}, {}, 'Candidate not found', 404);
    }

    const testURL = `https://smart-hiring.com/test/${testLink}`;

    // Send email via Mautic (implement the real service)
    await sendMauticEmail(candidate.email, `${candidate.firstName} ${candidate.lastName}`, {
      testLink: testURL,
      expiresAt: expiresAt.toISOString(),
    });

    return successResponse(res, { link: testURL }, {}, 'Test assigned', 201);
  } catch (error) {
    return errorResponse(res, {}, error, 'Failed to assign test');
  }
};
