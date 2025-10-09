"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCandidateJobsByCandidateId = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
;
function getStageFromStatus(status) {
    if (!status)
        return null;
    const s = status.toUpperCase();
    switch (s) {
        case 'APPLIED':
            return 'Pre Screening';
        case 'TEST_SENT':
            return 'Initial Assessment';
        case 'TEST_COMPLETED':
            return 'Assessment Completed';
        case 'OFFER_SENT':
            return 'Offer Letter Sent';
        case 'OFFER_ACCEPTED':
            return 'Hired';
        default:
            return 'Unknown';
    }
}
const getCandidateJobsByCandidateId = async (req, res) => {
    try {
        const body = req.body;
        const candidateId = body.candidate_id;
        if (!candidateId) {
            (0, response_1.errorResponse)(res, {}, {}, 'candidate_id is required in request body', statusCodes_1.HTTP_STATUS.BAD_REQUEST ?? 400);
            return;
        }
        const candidateJobs = await db_1.prisma.candidateJob.findMany({
            where: {
                candidateId,
                isActive: true,
            },
            include: {
                job: {
                    select: {
                        id: true,
                        jobId: true,
                        jobSummary: true,
                        jobRole: {
                            select: {
                                id: true,
                                name: true,
                            },
                        },
                    },
                },
                currentStatus: {
                    select: {
                        id: true,
                        status: true,
                        createdAt: true,
                        updatedAt: true,
                    },
                },
            },
            orderBy: { updatedAt: 'desc' },
        });
        const results = candidateJobs.map((cj) => {
            const rawStatus = cj.currentStatus?.status ?? null;
            const currentStatusValue = rawStatus ? rawStatus.replace(/_/g, ' ') : null;
            const stage = getStageFromStatus(rawStatus);
            return {
                candidateJobId: cj.id,
                jobDbId: cj.job?.id ?? null,
                jobExternalId: cj.job?.jobId ?? null,
                jobSummary: cj.job?.jobSummary ?? null,
                jobRole: cj.job?.jobRole?.name ?? null,
                currentStatus: currentStatusValue,
                stage,
                candidateJobUpdatedAt: cj.updatedAt,
            };
        });
        (0, response_1.successResponse)(res, { candidateId, jobs: results }, {}, results.length > 0 ? `Found ${results.length} job(s) for candidate` : 'No jobs found for candidate', statusCodes_1.HTTP_STATUS.OK ?? 200);
        return;
    }
    catch (err) {
        console.error('Error in getCandidateJobsByCandidateId:', err);
        (0, response_1.errorResponse)(res, {}, err, 'Failed to fetch jobs for candidate', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR ?? 500);
        return;
    }
};
exports.getCandidateJobsByCandidateId = getCandidateJobsByCandidateId;
