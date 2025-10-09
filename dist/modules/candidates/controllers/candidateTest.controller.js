"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTestStatus = exports.sendTestToSelectedCandidates = exports.getMultipleJobTestStatus = exports.sendTestLinksToMultipleCandidates = void 0;
exports.getCandidateMettlResultForJob = getCandidateMettlResultForJob;
const client_1 = require("@prisma/client");
const statusCodes_1 = require("../../../constants/statusCodes");
// import { HTTP_STATUS } from "./../../constants/statusCodes";
const response_1 = require("../../../utils/response");
const prisma = new client_1.PrismaClient();
const sendEmailViaService = async (jobId, userId, candidateIds) => {
    try {
        const emailPayload = {
            jobId,
            userId,
            candidateIds
        };
        const response = await fetch('http://44.222.228.28/api/email/send', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(emailPayload)
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(`Email service error: ${response.status} - ${errorData.message || 'Unknown error'}`);
        }
        const result = await response.json();
        console.log('Email service response:', result);
        return result;
    }
    catch (error) {
        console.error('Error calling email service:', error);
        throw error;
    }
};
const sendTestLinksToMultipleCandidates = async (req, res) => {
    try {
        const jobRequests = req.body;
        // Validation
        if (!Array.isArray(jobRequests) || jobRequests.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'Request body must be a non-empty array of job requests', 400);
            return;
        }
        // Validate each job request
        for (let i = 0; i < jobRequests.length; i++) {
            const jobRequest = jobRequests[i];
            if (!jobRequest.jobId) {
                (0, response_1.errorResponse)(res, {}, {}, `Job ID is required for request at index ${i}`, 400);
                return;
            }
            if (!jobRequest.userId) {
                (0, response_1.errorResponse)(res, {}, {}, `User ID is required for request at index ${i}`, 400);
                return;
            }
            if (!jobRequest.candidateIds || !Array.isArray(jobRequest.candidateIds) || jobRequest.candidateIds.length === 0) {
                (0, response_1.errorResponse)(res, {}, {}, `Candidate IDs array is required and cannot be empty for request at index ${i}`, 400);
                return;
            }
        }
        const jobResults = [];
        const globalErrors = [];
        let totalSuccessful = 0;
        let totalFailed = 0;
        let totalWarnings = 0;
        const testExpirationDays = 4;
        const expiresAt = new Date(Date.now() + testExpirationDays * 24 * 60 * 60 * 1000);
        // Process each job request
        for (const jobRequest of jobRequests) {
            try {
                const jobResult = await processSingleJobRequest(jobRequest, expiresAt);
                jobResults.push(jobResult);
                totalSuccessful += jobResult.successful;
                totalFailed += jobResult.failed;
                totalWarnings += jobResult.warnings || 0;
            }
            catch (jobError) {
                console.error(`Error processing job ${jobRequest.jobId}:`, jobError);
                const errorResult = {
                    jobId: jobRequest.jobId,
                    userId: jobRequest.userId,
                    jobTitle: 'Unknown',
                    jobStatus: 'Unknown',
                    totalRequested: jobRequest.candidateIds.length,
                    successful: 0,
                    failed: jobRequest.candidateIds.length,
                    warnings: 0,
                    testExpiresAt: expiresAt.toISOString(),
                    results: [],
                    errors: [{
                            type: 'job_processing_error',
                            message: jobError instanceof Error ? jobError.message : 'Failed to process job request'
                        }]
                };
                jobResults.push(errorResult);
                totalFailed += jobRequest.candidateIds.length;
            }
        }
        const responseData = {
            totalJobs: jobRequests.length,
            totalCandidates: jobRequests.reduce((sum, req) => sum + req.candidateIds.length, 0),
            totalSuccessful,
            totalFailed,
            totalWarnings,
            testExpiresAt: expiresAt.toISOString(),
            jobResults,
            summary: {
                successfulJobs: jobResults.filter(r => r.successful > 0).length,
                failedJobs: jobResults.filter(r => r.successful === 0).length,
                partialSuccessJobs: jobResults.filter(r => r.successful > 0 && r.failed > 0).length
            }
        };
        if (totalSuccessful === 0) {
            (0, response_1.errorResponse)(res, responseData, {}, 'Failed to send test to any candidates across all jobs', 400);
            return;
        }
        if (totalFailed > 0 || totalWarnings > 0) {
            const message = `Test sent to ${totalSuccessful} candidates across ${jobResults.length} jobs` +
                (totalFailed > 0 ? ` with ${totalFailed} failures` : '') +
                (totalWarnings > 0 ? ` and ${totalWarnings} warnings` : '');
            (0, response_1.successResponse)(res, responseData, {}, message, 207);
            return;
        }
        (0, response_1.successResponse)(res, responseData, {}, `Test successfully sent to all ${totalSuccessful} candidates across ${jobResults.length} jobs`, 200);
        return;
    }
    catch (error) {
        console.error('Error in sendTestLinksToMultipleCandidates:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to process test sending request');
        return;
    }
};
exports.sendTestLinksToMultipleCandidates = sendTestLinksToMultipleCandidates;
// Helper function to process a single job request
async function processSingleJobRequest(jobRequest, expiresAt) {
    const { jobId, userId, candidateIds } = jobRequest;
    const job = await prisma.job.findFirst({
        where: { id: jobId, isActive: true },
        include: { jobRole: true, customer: true, currentStatus: true },
    });
    if (!job)
        throw new Error('Job not found or inactive');
    if (!job.isTestRequired)
        throw new Error('Test is not required for this job');
    if (job.currentStatus?.status !== 'OPEN')
        throw new Error('Test can only be sent for jobs with OPEN status');
    const user = await prisma.user.findFirst({ where: { id: userId, isActive: true } });
    if (!user)
        throw new Error('User not found or inactive');
    const candidateJobs = await prisma.candidateJob.findMany({
        where: {
            jobId,
            candidateId: { in: candidateIds },
            isActive: true,
            candidate: { isActive: true },
        },
        include: {
            candidate: true,
            currentStatus: {
                select: { id: true, status: true, createdAt: true },
            },
        },
    });
    const validCandidateJobs = candidateJobs;
    if (validCandidateJobs.length === 0) {
        throw new Error('No active candidate applications found for the specified job and candidates');
    }
    const candidatesWithExistingTests = validCandidateJobs.filter(cj => cj.testLink !== null);
    const candidatesWithCompletedTests = validCandidateJobs.filter(cj => cj.testCompletedAt !== null);
    const candidatesToProcess = validCandidateJobs.filter(cj => cj.testLink === null &&
        cj.testCompletedAt === null &&
        !['TEST_SENT', 'TEST_COMPLETED', 'TEST_IN_PROGRESS'].includes(cj.currentStatus?.status || 'APPLIED'));
    if (candidatesToProcess.length === 0) {
        throw new Error('All specified candidates already have tests assigned or completed');
    }
    const results = [];
    const errors = [];
    const warnings = [];
    if (candidatesWithExistingTests.length > 0) {
        warnings.push({
            type: 'existing_tests',
            message: `${candidatesWithExistingTests.length} candidates already have test links assigned`,
            candidates: candidatesWithExistingTests.map(cj => ({
                candidateId: cj.candidateId,
                candidateName: `${cj.candidate.firstName} ${cj.candidate.lastName}`,
                status: cj.currentStatus?.status || 'APPLIED',
                testSentAt: cj.testSentAt,
            })),
        });
    }
    if (candidatesWithCompletedTests.length > 0) {
        warnings.push({
            type: 'completed_tests',
            message: `${candidatesWithCompletedTests.length} candidates have already completed tests`,
            candidates: candidatesWithCompletedTests.map(cj => ({
                candidateId: cj.candidateId,
                candidateName: `${cj.candidate.firstName} ${cj.candidate.lastName}`,
                testCompletedAt: cj.testCompletedAt,
            })),
        });
    }
    const mapping = await prisma.jobRoleAssessmentMapping.findUnique({
        where: { jobRoleId: job.jobRoleId },
    });
    if (!mapping || !mapping.mettlAssessmentId) {
        throw new Error('No Mettl assessment mapping found for this job role');
    }
    const emailSvcUrl = process.env.EMAIL_SVC_URL;
    if (!emailSvcUrl)
        throw new Error('EMAIL_SVC_URL is not configured');
    const candidatesToSchedule = candidatesToProcess.map((item) => ({
        name: `${item.candidate.firstName} ${item.candidate.lastName}`,
        email: item.candidate.email,
    }));
    const schedulePayload = {
        assessmentId: mapping.mettlAssessmentId,
        schedule: {
            name: `JOB-${job.jobId ?? job.id}-${Date.now()}`,
            sourceApp: 'Smart-Hiring',
            access: { type: 'ByInvitation', isCandidateCrfPrefilled: true, candidates: candidatesToSchedule },
            scheduleType: 'AlwaysOn',
            // optional webhooks:
            ...(process.env.METTL_HOOK_START ? { testStartNotificationUrl: process.env.METTL_HOOK_START } : {}),
            ...(process.env.METTL_HOOK_FINISH ? { testFinishNotificationUrl: process.env.METTL_HOOK_FINISH } : {}),
            ...(process.env.METTL_HOOK_GRADED ? { testGradedNotificationUrl: process.env.METTL_HOOK_GRADED } : {}),
        },
    };
    const scheduleResp = await fetch(`${emailSvcUrl}/api/mettl/schedules`, {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
        },
        body: JSON.stringify(schedulePayload),
    });
    if (!scheduleResp.ok) {
        const txt = await scheduleResp.text().catch(() => '');
        throw new Error(`Failed to create schedule via Emails Service: HTTP ${scheduleResp.status} ${txt}`);
    }
    const scheduleData = await scheduleResp.json().catch(() => ({}));
    if (!scheduleData?.scheduleLink) {
        throw new Error('Emails Service did not return scheduleLink');
    }
    const scheduleLink = scheduleData.scheduleLink;
    const accesskey = scheduleData.scheduleAccessKey;
    try {
        const candidateIdsForEmail = candidatesToProcess.map(cj => cj.candidateId);
        for (const candidateJob of candidatesToProcess) {
            try {
                let newStatusId = undefined;
                if ((candidateJob.currentStatus?.status ?? '').toUpperCase() !== 'TEST_SENT') {
                    const newStatus = await prisma.candidateJobStatus.create({
                        data: {
                            status: 'TEST_SENT',
                            candidateJobId: candidateJob.id,
                            createdById: userId,
                            updatedById: userId,
                        },
                    });
                    newStatusId = newStatus.id;
                }
                await prisma.candidateJob.update({
                    where: { id: candidateJob.id },
                    data: {
                        testLink: scheduleLink,
                        testSentAt: new Date(),
                        scheduleAccessKey: accesskey,
                        currentStatusId: newStatusId ?? candidateJob.currentStatus?.id ?? undefined,
                        updatedAt: new Date(),
                    },
                });
                results.push({
                    candidateId: candidateJob.candidateId,
                    candidateName: `${candidateJob.candidate.firstName} ${candidateJob.candidate.lastName}`,
                    email: candidateJob.candidate.email,
                    testLink: scheduleLink,
                    status: 'success',
                    sentAt: new Date().toISOString(),
                });
            }
            catch (candidateError) {
                console.error(`Error updating candidate ${candidateJob.candidateId}:`, candidateError);
                errors.push({
                    candidateId: candidateJob.candidateId,
                    candidateName: `${candidateJob.candidate.firstName} ${candidateJob.candidate.lastName}`,
                    error: candidateError instanceof Error ? candidateError.message : 'Database update failed',
                });
            }
        }
        await sendEmailViaService(jobId, userId, candidateIdsForEmail);
    }
    catch (emailError) {
        console.error('Email service failed:', emailError);
        throw new Error(`Failed to send emails via email service: ${emailError instanceof Error ? emailError.message : 'Unknown error'}`);
    }
    const processedCandidateIds = validCandidateJobs.map(cj => cj.candidateId);
    const notFoundCandidates = candidateIds.filter(id => !processedCandidateIds.includes(id));
    for (const candidateId of notFoundCandidates) {
        const candidateExists = await prisma.candidate.findUnique({ where: { id: candidateId } });
        if (!candidateExists) {
            errors.push({ candidateId, error: 'Candidate not found' });
        }
        else if (!candidateExists.isActive) {
            errors.push({ candidateId, error: 'Candidate is inactive' });
        }
        else {
            errors.push({ candidateId, error: 'Candidate not applied for this job or application is inactive' });
        }
    }
    return {
        jobId,
        userId,
        jobTitle: job.jobRole.name,
        jobStatus: job.currentStatus?.status,
        totalRequested: candidateIds.length,
        successful: results.length,
        failed: errors.length,
        warnings: warnings.length,
        testExpiresAt: expiresAt.toISOString(),
        results,
        errors: errors.length > 0 ? errors : undefined,
        // warnings: warnings.length > 0 ? warnings : undefined,
    };
}
// Additional utility function to check test status for multiple jobs
const getMultipleJobTestStatus = async (req, res) => {
    try {
        const { jobIds, candidateIds } = req.query;
        if (!jobIds) {
            (0, response_1.errorResponse)(res, {}, {}, 'Job IDs are required', 400);
            return;
        }
        const jobIdArray = Array.isArray(jobIds)
            ? jobIds
            : jobIds.split(',');
        let whereClause = {
            jobId: {
                in: jobIdArray
            },
            isActive: true
        };
        if (candidateIds) {
            const candidateIdArray = Array.isArray(candidateIds)
                ? candidateIds
                : candidateIds.split(',');
            whereClause.candidateId = {
                in: candidateIdArray
            };
        }
        const candidateJobs = await prisma.candidateJob.findMany({
            where: whereClause,
            include: {
                candidate: true,
                currentStatus: {
                    select: {
                        id: true,
                        status: true,
                        createdAt: true,
                    },
                },
                job: {
                    include: {
                        jobRole: true
                    }
                }
            },
            orderBy: {
                updatedAt: 'desc'
            }
        });
        // Group by job
        const jobStatusData = jobIdArray.map(jobId => {
            const jobCandidates = candidateJobs.filter(cj => cj.jobId === jobId);
            const jobInfo = jobCandidates[0]?.job;
            return {
                jobId,
                jobTitle: jobInfo?.jobRole?.name || 'Unknown',
                candidates: jobCandidates.map(cj => ({
                    candidateId: cj.candidateId,
                    candidateName: `${cj.candidate.firstName} ${cj.candidate.lastName}`,
                    email: cj.candidate.email,
                    status: cj.currentStatus?.status || 'APPLIED',
                    testSentAt: cj.testSentAt,
                    testCompletedAt: cj.testCompletedAt,
                    testLink: cj.testLink ? `https://smart-hiring.com/test/${cj.testLink}` : null,
                    hasTestLink: !!cj.testLink
                }))
            };
        });
        const totalCandidates = candidateJobs.length;
        (0, response_1.successResponse)(res, {
            jobs: jobStatusData,
            summary: {
                totalJobs: jobIdArray.length,
                totalCandidates,
                candidatesWithTests: candidateJobs.filter(cj => cj.testLink).length,
                completedTests: candidateJobs.filter(cj => cj.testCompletedAt).length
            }
        }, {}, `Retrieved test status for ${totalCandidates} candidates across ${jobIdArray.length} jobs`);
        return;
    }
    catch (error) {
        console.error('Error in getMultipleJobTestStatus:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to retrieve test status');
        return;
    }
};
exports.getMultipleJobTestStatus = getMultipleJobTestStatus;
// Keep the original single job function for backward compatibility
const sendTestToSelectedCandidates = async (req, res) => {
    try {
        // Convert single job request to array format and call the new function
        const singleJobRequest = [req.body];
        req.body = singleJobRequest;
        return await (0, exports.sendTestLinksToMultipleCandidates)(req, res);
    }
    catch (error) {
        console.error('Error in sendTestToSelectedCandidates:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to send test to candidates');
        return;
    }
};
exports.sendTestToSelectedCandidates = sendTestToSelectedCandidates;
// Original status function (keeping for backward compatibility)
const getTestStatus = async (req, res) => {
    try {
        const { jobId } = req.params;
        const { candidateIds } = req.query;
        if (!jobId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Job ID is required', 400);
            return;
        }
        let whereClause = {
            jobId: jobId,
            isActive: true
        };
        if (candidateIds) {
            const candidateIdArray = Array.isArray(candidateIds)
                ? candidateIds
                : candidateIds.split(',');
            whereClause.candidateId = {
                in: candidateIdArray
            };
        }
        const candidateJobs = await prisma.candidateJob.findMany({
            where: whereClause,
            include: {
                candidate: true,
                currentStatus: {
                    select: {
                        id: true,
                        status: true,
                        createdAt: true,
                    },
                },
            },
            orderBy: {
                updatedAt: 'desc'
            }
        });
        const statusData = candidateJobs.map(cj => ({
            candidateId: cj.candidateId,
            candidateName: `${cj.candidate.firstName} ${cj.candidate.lastName}`,
            email: cj.candidate.email,
            status: cj.currentStatus?.status || 'APPLIED',
            testSentAt: cj.testSentAt,
            testCompletedAt: cj.testCompletedAt,
            testLink: cj.testLink ? `https://smart-hiring.com/test/${cj.testLink}` : null,
            hasTestLink: !!cj.testLink
        }));
        (0, response_1.successResponse)(res, { candidateTestStatus: statusData }, {}, `Retrieved test status for ${statusData.length} candidates`);
        return;
    }
    catch (error) {
        console.error('Error in getTestStatus:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to retrieve test status');
        return;
    }
};
exports.getTestStatus = getTestStatus;
async function getCandidateMettlResultForJob(req, res) {
    try {
        const { candidate_id, job_id } = req.body || {};
        if (!candidate_id || !job_id) {
            (0, response_1.errorResponse)(res, {}, {}, "candidate_id and job_id are required", statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const cj = await prisma.candidateJob.findFirst({
            where: {
                candidateId: candidate_id,
                jobId: job_id,
                isActive: true,
                candidate: { isActive: true },
            },
            include: { candidate: true },
        });
        if (!cj) {
            (0, response_1.errorResponse)(res, {}, {}, "Active candidate application not found for the given job/candidate", statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        if (!cj.scheduleAccessKey) {
            (0, response_1.errorResponse)(res, {}, {}, "No schedule access key found for this candidate/job. Create a schedule first.", statusCodes_1.HTTP_STATUS.CONFLICT);
            return;
        }
        const candidateEmail = cj.candidate.email;
        if (!candidateEmail) {
            (0, response_1.errorResponse)(res, {}, {}, "Candidate email is missing", statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const emailSvcUrl = process.env.EMAIL_SVC_URL;
        if (!emailSvcUrl) {
            (0, response_1.errorResponse)(res, {}, {}, "EMAIL_SVC_URL is not configured", statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            return;
        }
        const url = `${emailSvcUrl}/api/mettl/schedules/${encodeURIComponent(cj.scheduleAccessKey)}/candidates/${encodeURIComponent(candidateEmail)}?rs=true`;
        const resp = await fetch(url, {
            method: "GET"
        });
        const payload = await resp.json().catch(() => ({}));
        if (!resp.ok) {
            const msg = (payload && (payload.error || payload.message)) ||
                `Emails Service error: HTTP ${resp.status}`;
            (0, response_1.errorResponse)(res, {}, {}, msg, statusCodes_1.HTTP_STATUS.BAD_GATEWAY);
            return;
        }
        const normalized = payload.normalized;
        const reportData = {
            'status': normalized.status,
            'score': normalized.score,
            'performance': normalized.performance,
            'maxScore': normalized.maxScore,
            'percentile': normalized.percentile,
            'pdfReport': normalized.pdfReport,
            'htmlReport': normalized.htmlReport
        };
        const testReport = await prisma.candidateTestReport.upsert({
            where: { candidateJobId: cj.id },
            create: {
                candidateJobId: cj.id,
                reportData: reportData,
                score: payload.normalized.score ?? null,
                passed: normalized.performance === "Pass" ? true : false,
                html_report_url: payload.normalized.htmlReport || null,
                pdf_report_url: payload.normalized.pdfReport || null,
            },
            update: {
                score: payload.normalized.score ?? null,
                passed: normalized.performance === "Pass" ? true : false,
                reportData: reportData,
                html_report_url: payload.normalized.htmlReport || null,
                pdf_report_url: payload.normalized.pdfReport || null,
            },
            include: { candidateJob: true },
        });
        (0, response_1.successResponse)(res, {
            candidateId: candidate_id,
            jobId: job_id,
            scheduleAccessKey: cj.scheduleAccessKey,
            email: candidateEmail,
            result: testReport.reportData ?? null,
            // raw: payload.raw ?? null,
        }, {}, "Candidate test result fetched", statusCodes_1.HTTP_STATUS.OK);
        return;
    }
    catch (err) {
        console.error("getCandidateMettlResultForJob error:", err);
        (0, response_1.errorResponse)(res, {}, { error: err?.message ?? String(err) }, "Failed to fetch candidate result", statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
}
