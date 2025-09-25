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

export async function createOrUpdateJobRoleAssessmentMapping(req: Request, res: Response) {
  try {
    const { jobRoleId, mettlAssessmentId, isActive } = req.body || {};

    if (!jobRoleId || typeof jobRoleId !== "string") {
      return errorResponse(res, {}, {}, "jobRoleId is required and must be a string", HTTP_STATUS.BAD_REQUEST);
    }
    if (!mettlAssessmentId || typeof mettlAssessmentId !== "string") {
      return errorResponse(res, {}, {}, "mettlAssessmentId is required and must be a string", HTTP_STATUS.BAD_REQUEST);
    }

    const jobRole = await prisma.jobRole.findUnique({ where: { id: jobRoleId } });
    if (!jobRole) {
      return errorResponse(res, {}, {}, "JobRole not found", HTTP_STATUS.NOT_FOUND);
    }

    const mapping = await prisma.jobRoleAssessmentMapping.upsert({
      where: { jobRoleId },
      update: {
        mettlAssessmentId,
        isActive: typeof isActive === "boolean" ? isActive : true,
        updatedAt: new Date(),
      },
      create: {
        jobRoleId,
        mettlAssessmentId,
        isActive: typeof isActive === "boolean" ? isActive : true,
      },
    });

    return successResponse(
      res,
      mapping,
      {},
      "JobRoleAssessmentMapping created/updated successfully",
      HTTP_STATUS.OK
    );
  } catch (err: any) {
    console.error("createOrUpdateJobRoleAssessmentMapping error:", err);
    return errorResponse(
      res,
      {},
      { error: err?.message ?? String(err) },
      "Failed to create or update JobRoleAssessmentMapping",
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
}