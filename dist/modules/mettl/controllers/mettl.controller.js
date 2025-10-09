"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMettlAssessments = getMettlAssessments;
exports.createOrUpdateJobRoleAssessmentMapping = createOrUpdateJobRoleAssessmentMapping;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
// Valid status values for CandidateJob
async function getMettlAssessments(req, res) {
    try {
        const page = req.query.page ? String(req.query.page) : "1";
        const pageSize = req.query.pageSize ? String(req.query.pageSize) : "50";
        const query = req.query.query ? String(req.query.query) : "";
        const emailSvcUrl = process.env.EMAIL_SVC_URL;
        if (!emailSvcUrl)
            return res.status(500).json({ success: false, error: "EMAIL_SVC_URL not configured" });
        const url = new URL(`${emailSvcUrl.replace(/\/+$/, "")}/api/mettl/assessments`);
        url.searchParams.set("page", page);
        url.searchParams.set("pageSize", pageSize);
        if (query)
            url.searchParams.set("query", query);
        const resp = await fetch(url.toString(), {
            method: "GET",
            headers: {
                "content-type": "application/json",
            },
        });
        const payload = await resp.json().catch(() => ({}));
        if (!resp.ok) {
            const msg = payload?.error || payload?.message || `Email service returned HTTP ${resp.status}`;
            (0, response_1.errorResponse)(res, {}, msg, 'Failed to retrieve mettl assessements');
        }
        const assessementsPayload = payload?.data?.assessments;
        const assessements = assessementsPayload.map((item) => ({
            assessmentId: item.assessmentId,
            name: item.name,
        }));
        (0, response_1.successResponse)(res, assessements, {}, `Assessements retrieved successfully`);
    }
    catch (err) {
        console.error("getMettlAssessments error:", err);
        (0, response_1.errorResponse)(res, {}, err, 'Failed to retrieve mettl assessements');
    }
}
async function createOrUpdateJobRoleAssessmentMapping(req, res) {
    try {
        const { jobRoleId, mettlAssessmentId, isActive } = req.body || {};
        if (!jobRoleId || typeof jobRoleId !== "string") {
            return (0, response_1.errorResponse)(res, {}, {}, "jobRoleId is required and must be a string", statusCodes_1.HTTP_STATUS.BAD_REQUEST);
        }
        if (!mettlAssessmentId || typeof mettlAssessmentId !== "string") {
            return (0, response_1.errorResponse)(res, {}, {}, "mettlAssessmentId is required and must be a string", statusCodes_1.HTTP_STATUS.BAD_REQUEST);
        }
        const jobRole = await db_1.prisma.jobRole.findUnique({ where: { id: jobRoleId } });
        if (!jobRole) {
            return (0, response_1.errorResponse)(res, {}, {}, "JobRole not found", statusCodes_1.HTTP_STATUS.NOT_FOUND);
        }
        const mapping = await db_1.prisma.jobRoleAssessmentMapping.upsert({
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
        return (0, response_1.successResponse)(res, mapping, {}, "JobRoleAssessmentMapping created/updated successfully", statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error("createOrUpdateJobRoleAssessmentMapping error:", err);
        return (0, response_1.errorResponse)(res, {}, { error: err?.message ?? String(err) }, "Failed to create or update JobRoleAssessmentMapping", statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
}
