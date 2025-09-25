import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { Parser } from 'json2csv';
import { updateCandidateJobStatus as updateCandidateJobStatusService } from '../services/candidateJobStatusService';
import { name } from '@azure/msal-node/dist/packageMetadata';

// Valid status values for CandidateJob
export async function getMettlAssessments(req: Request, res: Response) {
  try {
    const page = req.query.page ? String(req.query.page) : "1";
    const pageSize = req.query.pageSize ? String(req.query.pageSize) : "50";
    const query = req.query.query ? String(req.query.query) : "";

    const emailSvcUrl = process.env.EMAIL_SVC_URL;
    if (!emailSvcUrl) return res.status(500).json({ success: false, error: "EMAIL_SVC_URL not configured" });

    const url = new URL(`${emailSvcUrl.replace(/\/+$/, "")}/api/mettl/assessments`);
    url.searchParams.set("page", page);
    url.searchParams.set("pageSize", pageSize);
    if (query) url.searchParams.set("query", query);

    const resp = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "content-type": "application/json",
      },
    });

    const payload = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const msg = payload?.error || payload?.message || `Email service returned HTTP ${resp.status}`;
      errorResponse(res, {}, msg, 'Failed to retrieve mettl assessements');
    }

    const assessementsPayload = payload?.data?.assessments;

    type AssessementResponse = {
      assessmentId: string;
      name: string;
    };

    const assessements: AssessementResponse[] = assessementsPayload.map((item: { assessmentId: string; name: string; }) => ({
      assessmentId: item.assessmentId,
      name: item.name,
    }));

    successResponse(res, assessements, {}, `Assessements retrieved successfully`);
  } catch (err: any) {
    console.error("getMettlAssessments error:", err);
    errorResponse(res, {}, err, 'Failed to retrieve mettl assessements');
  }
}