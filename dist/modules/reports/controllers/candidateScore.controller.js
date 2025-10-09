"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.candidateTestReportExportCsv = exports.getCandidateTestReports = void 0;
exports.candidateTestStartedHandler = candidateTestStartedHandler;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
// Helper function to format dates consistently as DD/MM/YYYY
const formatDateConsistent = (date) => {
    const d = new Date(date);
    const day = d.getDate().toString().padStart(2, '0');
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
};
// valid candidate job statuses (keep same as your jobController)
const VALID_STATUSES = [
    'APPLIED', 'TEST_SENT', 'TEST_COMPLETED', 'TEST_PASSED', 'TEST_FAILED',
    'HIRED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'REJECTED',
    'ON_HOLD', 'CLOSED'
];
const isValidStatus = (searchTerm) => {
    return VALID_STATUSES.includes(searchTerm.toUpperCase());
};
const extractPdfUrlFromReportData = (reportData, pdf_report_url_col) => {
    if (pdf_report_url_col)
        return pdf_report_url_col;
    if (!reportData)
        return null;
    let parsed = reportData;
    if (typeof reportData === 'string') {
        try {
            parsed = JSON.parse(reportData);
        }
        catch (err) {
            parsed = reportData;
        }
    }
    const tries = [
        () => parsed?.pdfReport,
        () => parsed?.report?.pdfUrl,
        () => parsed?.report?.pdf,
        () => parsed?.pdf,
        () => parsed?.reportUrl,
        () => parsed?.report?.files?.find((f) => f.type === 'pdf')?.url,
        () => parsed?.files?.find((f) => f.mime === 'application/pdf')?.url,
        () => parsed?.result?.report_url,
    ];
    for (const fn of tries) {
        try {
            const v = fn();
            if (typeof v === 'string' && v.trim().length)
                return v;
        }
        catch (e) {
            // ignore and continue
        }
    }
    return null;
};
const getCandidateTestReports = async (req, res) => {
    try {
        const { page = '1', limit = '10', search = '', jobIds, customerIds, jobRoleIds, passed, testStatuses, statuses, sortBy = 'createdAt', order = 'desc', from, to, } = req.body;
        const pageNumber = Math.max(1, parseInt(page, 10) || 1);
        const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
        const skip = (pageNumber - 1) * pageSize;
        const direction = order.toLowerCase() === 'asc' ? 'asc' : 'desc';
        const reportWhere = {
            isActive: true,
        };
        // Handle date range
        if (from || to) {
            reportWhere.createdAt = {};
            if (from)
                reportWhere.createdAt.gte = new Date(from);
            if (to)
                reportWhere.createdAt.lte = new Date(to);
        }
        // Handle passed filter - convert from statuses if available
        if (statuses && Array.isArray(statuses) && statuses.length > 0) {
            const validStatuses = statuses.filter(s => ['PASS', 'FAIL', 'UNKNOWN'].includes(s));
            if (validStatuses.length > 0) {
                if (validStatuses.includes('PASS') && validStatuses.includes('FAIL')) {
                    // Both PASS and FAIL - no filter needed
                }
                else if (validStatuses.includes('PASS')) {
                    reportWhere.passed = true;
                }
                else if (validStatuses.includes('FAIL')) {
                    reportWhere.passed = false;
                }
                // If only UNKNOWN is selected, we don't filter by passed
            }
        }
        else if (passed !== undefined) {
            if (passed === 'true' || passed === 'false' || passed === true || passed === false) {
                reportWhere.passed = passed === 'true' || passed === true;
            }
            else {
                (0, response_1.errorResponse)(res, null, {}, 'Invalid passed value, must be true or false', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        const searchTerm = search?.trim();
        const searchFilters = [];
        if (searchTerm) {
            const s = searchTerm;
            searchFilters.push({ candidateJob: { candidate: { firstName: { contains: s, mode: 'insensitive' } } } }, { candidateJob: { candidate: { lastName: { contains: s, mode: 'insensitive' } } } }, { candidateJob: { candidate: { email: { contains: s, mode: 'insensitive' } } } }, { candidateJob: { job: { jobRole: { name: { contains: s, mode: 'insensitive' } } } } }, { candidateJob: { job: { customer: { name: { contains: s, mode: 'insensitive' } } } } });
            if (isValidStatus(s)) {
                searchFilters.push({ candidateJob: { currentStatus: { status: { equals: s.toUpperCase() } } } });
            }
            // Full name search - split search term into words and match firstName + lastName
            const words = searchTerm.trim().split(/\s+/).filter((word) => word.length > 0);
            if (words.length >= 2) {
                // For multi-word searches, try different combinations
                for (let i = 0; i < words.length; i++) {
                    for (let j = i + 1; j < words.length; j++) {
                        const firstName = words[i];
                        const lastName = words[j];
                        // Match firstName in firstName field AND lastName in lastName field
                        searchFilters.push({
                            AND: [
                                { candidateJob: { candidate: { firstName: { contains: firstName, mode: 'insensitive' } } } },
                                { candidateJob: { candidate: { lastName: { contains: lastName, mode: 'insensitive' } } } }
                            ]
                        });
                        // Also try reverse order (lastName in firstName field AND firstName in lastName field)
                        searchFilters.push({
                            AND: [
                                { candidateJob: { candidate: { firstName: { contains: lastName, mode: 'insensitive' } } } },
                                { candidateJob: { candidate: { lastName: { contains: firstName, mode: 'insensitive' } } } }
                            ]
                        });
                    }
                }
            }
        }
        // Handle multiple filter parameters
        if (jobIds || customerIds || jobRoleIds) {
            reportWhere.candidateJob = { isActive: true };
            if (jobIds) {
                const ids = Array.isArray(jobIds) ? jobIds.filter(Boolean) : [jobIds].filter(Boolean);
                if (ids.length > 0) {
                    reportWhere.candidateJob.jobId = { in: ids };
                }
            }
            if (customerIds) {
                const ids = Array.isArray(customerIds) ? customerIds.filter(Boolean) : [customerIds].filter(Boolean);
                if (ids.length > 0) {
                    if (!reportWhere.candidateJob.job)
                        reportWhere.candidateJob.job = {};
                    reportWhere.candidateJob.job.customerId = { in: ids };
                }
            }
            if (jobRoleIds) {
                const ids = Array.isArray(jobRoleIds) ? jobRoleIds.filter(Boolean) : [jobRoleIds].filter(Boolean);
                if (ids.length > 0) {
                    if (!reportWhere.candidateJob.job)
                        reportWhere.candidateJob.job = {};
                    reportWhere.candidateJob.job.jobRoleId = { in: ids };
                }
            }
        }
        if (searchFilters.length) {
            reportWhere.AND = reportWhere.AND || [];
            reportWhere.AND.push({ OR: searchFilters });
        }
        let orderBy = {};
        switch (sortBy) {
            case 'fullName':
                orderBy = { candidateJob: { candidate: { firstName: direction } } };
                break;
            case 'email':
                orderBy = { candidateJob: { candidate: { email: direction } } };
                break;
            case 'jobRole':
                orderBy = { candidateJob: { job: { jobRole: { name: direction } } } };
                break;
            case 'customer':
                orderBy = { candidateJob: { job: { customer: { name: direction } } } };
                break;
            case 'score':
            case 'createdAt':
            case 'updatedAt':
                orderBy = { [sortBy]: direction };
                break;
            default:
                orderBy = { createdAt: 'desc' };
        }
        const [reports, total] = await Promise.all([
            db_1.prisma.candidateTestReport.findMany({
                where: reportWhere,
                skip,
                take: pageSize,
                orderBy,
                include: {
                    candidateJob: {
                        include: {
                            candidate: {
                                select: { id: true, firstName: true, lastName: true, email: true },
                            },
                            job: {
                                select: {
                                    id: true,
                                    jobSummary: true,
                                    jobRole: { select: { id: true, name: true } },
                                    customer: { select: { id: true, name: true } },
                                },
                            },
                            currentStatus: { select: { id: true, status: true, createdAt: true } },
                        },
                    },
                },
            }),
            db_1.prisma.candidateTestReport.count({ where: reportWhere }),
        ]);
        const mapped = reports.map(r => {
            const cj = r.candidateJob || {};
            const candidate = cj.candidate || {};
            const job = cj.job || {};
            const pdfUrl = extractPdfUrlFromReportData(r.reportData, r.pdf_report_url ?? r.pdfReportUrl ?? null);
            const testTaken = !!cj.testSentAt;
            let resolvedTestStatus = null;
            const cjCurrentStatus = cj.currentStatus?.status;
            if (cjCurrentStatus) {
                resolvedTestStatus = String(cjCurrentStatus);
            }
            else {
                try {
                    const rd = (typeof r.reportData === 'string') ? JSON.parse(r.reportData) : r.reportData;
                    resolvedTestStatus = rd?.status || rd?.testStatus || rd?.result?.status || null;
                }
                catch (e) {
                    resolvedTestStatus = null;
                }
            }
            return {
                candidateTestReportId: r.id,
                candidateJobId: r.candidateJobId,
                fullName: `${candidate.firstName || ''} ${candidate.lastName || ''}`.trim(),
                email: candidate.email || null,
                jobRole: job.jobRole ? { id: job.jobRole.id, name: job.jobRole.name } : null,
                customer: job.customer ? { id: job.customer.id, name: job.customer.name } : null,
                testTaken,
                status: (r.passed === true) ? 'PASS' : (r.passed === false ? 'FAIL' : 'UNKNOWN'),
                testStatus: resolvedTestStatus,
                score: r.score ?? null,
                pdfReportUrl: pdfUrl,
                reportData: r.reportData ?? null,
                createdAt: r.createdAt,
                updatedAt: r.updatedAt,
            };
        });
        let finalData = mapped;
        // Handle multiple testStatuses
        if (testStatuses && Array.isArray(testStatuses) && testStatuses.length > 0) {
            const statuses = testStatuses.map(s => s.toString().toUpperCase());
            // Filter out empty statuses
            const validStatuses = statuses.filter(s => s.trim() !== '');
            if (validStatuses.length > 0) {
                finalData = mapped.filter(item => {
                    const ts = (item.testStatus || '').toString().toUpperCase();
                    return validStatuses.includes(ts);
                });
            }
        }
        // Handle statuses filter (for status field)
        if (statuses && Array.isArray(statuses) && statuses.length > 0) {
            const validStatuses = statuses.filter(s => ['PASS', 'FAIL', 'UNKNOWN'].includes(s));
            if (validStatuses.length > 0) {
                finalData = finalData.filter(item => {
                    return validStatuses.includes(item.status);
                });
            }
        }
        (0, response_1.successResponse)(res, {
            page: pageNumber,
            totalPages: Math.ceil(total / pageSize),
            totalItems: total,
            pageSize,
            hasNextPage: pageNumber < Math.ceil(total / pageSize),
            hasPrevPage: pageNumber > 1,
            reports: finalData,
        });
    }
    catch (error) {
        console.error('Error fetching candidate test reports:', error);
        (0, response_1.errorResponse)(res, error, 'Failed to fetch candidate test reports');
    }
};
exports.getCandidateTestReports = getCandidateTestReports;
async function candidateTestStartedHandler(req, res) {
    try {
        const { accessKey, email, candidateInstanceId, startTime, rawWebhook, } = req.body || {};
        if (!accessKey || !email) {
            (0, response_1.errorResponse)(res, {}, {}, "accessKey and email required", statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const idem = req.header("X-Idempotency-Key") ?? `mtl:start:${accessKey}:${email}`;
        let candidateJob = await db_1.prisma.candidateJob.findFirst({
            where: {
                scheduleAccessKey: accessKey,
                isActive: true,
                candidate: { email, isActive: true },
            },
            include: { candidate: true },
        });
        if (!candidateJob && candidateInstanceId) {
            const report = await db_1.prisma.candidateTestReport.findFirst({
                where: { reportData: { path: ["candidate_instance_id"], equals: candidateInstanceId } }
            });
            if (report) {
                candidateJob = await db_1.prisma.candidateJob.findUnique({ where: { id: report.candidateJobId }, include: { candidate: true } });
                candidateJob = await db_1.prisma.candidateJob.findUnique({ where: { id: report.candidateJobId }, include: { candidate: true } });
            }
        }
        if (!candidateJob) {
            (0, response_1.errorResponse)(res, {}, {}, "CandidateJob not found for accessKey+email", statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        if (candidateJob.testSentAt) {
            (0, response_1.successResponse)(res, { candidateJobId: candidateJob.id, alreadyStarted: true }, {}, "Already started", statusCodes_1.HTTP_STATUS.OK);
            return;
        }
        let startDate;
        if (startTime) {
            const asNum = Number(startTime);
            if (!Number.isNaN(asNum) && String(startTime).length <= 13) {
                startDate = new Date(asNum * (String(asNum).length <= 10 ? 1000 : 1));
            }
            else {
                const parsed = new Date(String(startTime));
                startDate = isNaN(parsed.getTime()) ? new Date() : parsed;
            }
        }
        else {
            startDate = new Date();
        }
        const updated = await db_1.prisma.candidateJob.update({
            where: { id: candidateJob.id },
            data: {
                // status: "Test In Progress",
                testSentAt: startDate,
                updatedAt: new Date(),
            },
        });
        (0, response_1.successResponse)(res, { candidateJobId: candidateJob.id, testStartedAt: updated.testSentAt }, {}, "Candidate marked as Test In Progress", statusCodes_1.HTTP_STATUS.OK);
        return;
    }
    catch (err) {
        console.error("candidateTestStartedHandler error:", err);
        (0, response_1.errorResponse)(res, {}, { error: err?.message ?? String(err) }, "Failed to process test start", statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
}
const candidateTestReportExportCsv = async (req, res) => {
    try {
        const { search = '', jobIds, customerIds, jobRoleIds, passed, testStatuses, statuses, sortBy = 'createdAt', order = 'desc', from, to, } = req.query;
        // Parse array parameters from query strings
        const parseArrayParam = (param) => {
            if (!param)
                return [];
            if (Array.isArray(param))
                return param;
            if (typeof param === 'string') {
                try {
                    // Try to parse as JSON array first
                    const parsed = JSON.parse(param);
                    return Array.isArray(parsed) ? parsed : [param];
                }
                catch {
                    // If not JSON, treat as comma-separated or single value
                    return param.includes(',') ? param.split(',').map(s => s.trim()) : [param];
                }
            }
            return [];
        };
        const statusesArray = parseArrayParam(statuses);
        const testStatusesArray = parseArrayParam(testStatuses);
        const jobIdsArray = parseArrayParam(jobIds);
        const customerIdsArray = parseArrayParam(customerIds);
        const jobRoleIdsArray = parseArrayParam(jobRoleIds);
        const direction = order.toLowerCase() === 'asc' ? 'asc' : 'desc';
        const reportWhere = {
            isActive: true,
        };
        // Handle date range
        if (from || to) {
            reportWhere.createdAt = {};
            if (from)
                reportWhere.createdAt.gte = new Date(from);
            if (to)
                reportWhere.createdAt.lte = new Date(to);
        }
        // Handle passed filter - convert from statuses if available
        if (statusesArray.length > 0) {
            const validStatuses = statusesArray.filter(s => ['PASS', 'FAIL', 'UNKNOWN'].includes(s));
            if (validStatuses.length > 0) {
                if (validStatuses.includes('PASS') && validStatuses.includes('FAIL')) {
                    // Both PASS and FAIL - no filter needed
                }
                else if (validStatuses.includes('PASS')) {
                    reportWhere.passed = true;
                }
                else if (validStatuses.includes('FAIL')) {
                    reportWhere.passed = false;
                }
                // If only UNKNOWN is selected, we don't filter by passed
            }
        }
        else if (passed !== undefined) {
            const passedStr = String(passed);
            if (passedStr === 'true' || passedStr === 'false') {
                reportWhere.passed = passedStr === 'true';
            }
            else {
                (0, response_1.errorResponse)(res, null, {}, 'Invalid passed value, must be true or false', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        const searchTerm = search?.trim();
        const searchFilters = [];
        if (searchTerm) {
            const s = searchTerm;
            searchFilters.push({ candidateJob: { candidate: { firstName: { contains: s, mode: 'insensitive' } } } }, { candidateJob: { candidate: { lastName: { contains: s, mode: 'insensitive' } } } }, { candidateJob: { candidate: { email: { contains: s, mode: 'insensitive' } } } }, { candidateJob: { job: { jobRole: { name: { contains: s, mode: 'insensitive' } } } } }, { candidateJob: { job: { customer: { name: { contains: s, mode: 'insensitive' } } } } });
            if (isValidStatus(s)) {
                searchFilters.push({ candidateJob: { currentStatus: { status: { equals: s.toUpperCase() } } } });
            }
        }
        // Handle multiple filter parameters
        if (jobIdsArray.length > 0 || customerIdsArray.length > 0 || jobRoleIdsArray.length > 0) {
            reportWhere.candidateJob = { isActive: true };
            if (jobIdsArray.length > 0) {
                const ids = jobIdsArray.filter(Boolean);
                if (ids.length > 0) {
                    reportWhere.candidateJob.jobId = { in: ids };
                }
            }
            if (customerIdsArray.length > 0) {
                const ids = customerIdsArray.filter(Boolean);
                if (ids.length > 0) {
                    if (!reportWhere.candidateJob.job)
                        reportWhere.candidateJob.job = {};
                    reportWhere.candidateJob.job.customerId = { in: ids };
                }
            }
            if (jobRoleIdsArray.length > 0) {
                const ids = jobRoleIdsArray.filter(Boolean);
                if (ids.length > 0) {
                    if (!reportWhere.candidateJob.job)
                        reportWhere.candidateJob.job = {};
                    reportWhere.candidateJob.job.jobRoleId = { in: ids };
                }
            }
        }
        if (searchFilters.length) {
            reportWhere.AND = reportWhere.AND || [];
            reportWhere.AND.push({ OR: searchFilters });
        }
        let orderBy = {};
        switch (sortBy) {
            case 'fullName':
                orderBy = { candidateJob: { candidate: { firstName: direction } } };
                break;
            case 'email':
                orderBy = { candidateJob: { candidate: { email: direction } } };
                break;
            case 'jobRole':
                orderBy = { candidateJob: { job: { jobRole: { name: direction } } } };
                break;
            case 'customer':
                orderBy = { candidateJob: { job: { customer: { name: direction } } } };
                break;
            case 'score':
            case 'createdAt':
            case 'updatedAt':
                orderBy = { [sortBy]: direction };
                break;
            default:
                orderBy = { createdAt: 'desc' };
        }
        // Fetch all reports without pagination for CSV export
        const reports = await db_1.prisma.candidateTestReport.findMany({
            where: reportWhere,
            orderBy,
            include: {
                candidateJob: {
                    include: {
                        candidate: {
                            select: { id: true, firstName: true, lastName: true, email: true },
                        },
                        job: {
                            select: {
                                id: true,
                                jobSummary: true,
                                jobRole: { select: { id: true, name: true } },
                                customer: { select: { id: true, name: true } },
                            },
                        },
                        currentStatus: { select: { id: true, status: true, createdAt: true } },
                    },
                },
            },
        });
        const mapped = reports.map(r => {
            const cj = r.candidateJob || {};
            const candidate = cj.candidate || {};
            const job = cj.job || {};
            const pdfUrl = extractPdfUrlFromReportData(r.reportData, r.pdf_report_url ?? r.pdfReportUrl ?? null);
            const testTaken = !!cj.testSentAt;
            let resolvedTestStatus = null;
            const cjCurrentStatus = cj.currentStatus?.status;
            if (cjCurrentStatus) {
                resolvedTestStatus = String(cjCurrentStatus);
            }
            else {
                try {
                    const rd = (typeof r.reportData === 'string') ? JSON.parse(r.reportData) : r.reportData;
                    resolvedTestStatus = rd?.status || rd?.testStatus || rd?.result?.status || null;
                }
                catch (e) {
                    resolvedTestStatus = null;
                }
            }
            return {
                candidateTestReportId: r.id,
                candidateJobId: r.candidateJobId,
                fullName: `${candidate.firstName || ''} ${candidate.lastName || ''}`.trim(),
                email: candidate.email || '',
                jobRole: job.jobRole ? job.jobRole.name : '',
                customer: job.customer ? job.customer.name : '',
                testTaken: testTaken ? 'Yes' : 'No',
                status: (r.passed === true) ? 'PASS' : (r.passed === false ? 'FAIL' : ''),
                testStatus: resolvedTestStatus || '',
                score: r.score ?? '',
                pdfReportUrl: pdfUrl || '',
                createdAt: r.createdAt ? `="${formatDateConsistent(r.createdAt)}"` : '',
                updatedAt: r.updatedAt ? `="${formatDateConsistent(r.updatedAt)}"` : '',
            };
        });
        let finalData = mapped;
        // Handle multiple testStatuses
        if (testStatusesArray.length > 0) {
            const statuses = testStatusesArray.map(s => s.toString().toUpperCase());
            // Filter out empty statuses
            const validStatuses = statuses.filter(s => s.trim() !== '');
            if (validStatuses.length > 0) {
                finalData = mapped.filter(item => {
                    const ts = (item.testStatus || '').toString().toUpperCase();
                    return validStatuses.includes(ts);
                });
            }
        }
        // Handle statuses filter (for status field)
        if (statusesArray.length > 0) {
            const validStatuses = statusesArray.filter(s => ['PASS', 'FAIL', 'UNKNOWN'].includes(s));
            if (validStatuses.length > 0) {
                finalData = finalData.filter(item => {
                    return validStatuses.includes(item.status);
                });
            }
        }
        // Transform data for CSV with hyperlink support
        const csvData = finalData.map(item => ({
            'Test Report ID': item.candidateTestReportId || '',
            'Candidate Job ID': item.candidateJobId || '',
            'Full Name': item.fullName || '',
            'Email': item.email || '',
            'Job Role': item.jobRole || '',
            'Customer': item.customer || '',
            'Test Taken': item.testTaken || '',
            'Test Result': item.status || '',
            'Test Status': item.testStatus || '',
            'Score': item.score || '',
            'PDF Report URL': item.pdfReportUrl || '',
            'Created Date': item.createdAt || '',
            'Updated Date': item.updatedAt || '',
        }));
        // Generate filename with timestamp
        const timestamp = new Date().toISOString().split('T')[0];
        const filename = `candidate_test_reports_export_${timestamp}.csv`;
        // Set response headers
        res.header('Content-Type', 'text/csv; charset=utf-8');
        res.header('Content-Disposition', `attachment; filename="${filename}"`);
        if (csvData.length === 0) {
            return res.send('\uFEFF' + 'No data found');
        }
        // Get headers from first row
        const headers = Object.keys(csvData[0]);
        // Create CSV content with hyperlink support
        const csvContent = [
            headers.join(','),
            ...csvData.map(row => headers.map(header => {
                const value = row[header];
                // Handle date fields with special formatting (prevent Excel auto-formatting)
                if ((header === 'Created Date' || header === 'Updated Date') && typeof value === 'string' && value.startsWith('=')) {
                    return value; // Don't wrap date formulas that are already formatted for Excel
                }
                // Handle PDF Report URLs - display as plain URL for Excel auto-detection
                if (header === 'PDF Report URL' && value && typeof value === 'string' && value.startsWith('http')) {
                    return value; // Plain URL - Excel will auto-convert to clickable link
                }
                // Escape commas and quotes in CSV
                if (typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))) {
                    return `"${value.replace(/"/g, '""')}"`;
                }
                return value || '';
            }).join(','))
        ].join('\n');
        // Add BOM for proper Excel encoding
        res.send('\uFEFF' + csvContent);
    }
    catch (error) {
        console.error('Error exporting candidate test reports CSV:', error);
        (0, response_1.errorResponse)(res, error, 'CSV export failed');
    }
};
exports.candidateTestReportExportCsv = candidateTestReportExportCsv;
