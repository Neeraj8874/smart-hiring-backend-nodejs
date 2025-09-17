import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { Parser } from 'json2csv';

// valid candidate job statuses (keep same as your jobController)
const VALID_STATUSES = [
  'APPLIED', 'TEST_SENT', 'TEST_COMPLETED', 'TEST_PASSED', 'TEST_FAILED',
  'HIRED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'REJECTED',
  'ON_HOLD', 'CLOSED'
];

const isValidStatus = (searchTerm: string): boolean => {
  return VALID_STATUSES.includes(searchTerm.toUpperCase());
};

const extractPdfUrlFromReportData = (reportData: any, pdf_report_url_col?: string | null): string | null => {
  if (pdf_report_url_col) return pdf_report_url_col;

  if (!reportData) return null;

  let parsed = reportData;
  if (typeof reportData === 'string') {
    try {
      parsed = JSON.parse(reportData);
    } catch (err) {
      parsed = reportData;
    }
  }

  const tries = [
    () => parsed?.pdfReport,
    () => parsed?.report?.pdfUrl,
    () => parsed?.report?.pdf,
    () => parsed?.pdf,
    () => parsed?.reportUrl,
    () => parsed?.report?.files?.find((f: any) => f.type === 'pdf')?.url,
    () => parsed?.files?.find((f: any) => f.mime === 'application/pdf')?.url,
    () => parsed?.result?.report_url,
  ];

  for (const fn of tries) {
    try {
      const v = fn();
      if (typeof v === 'string' && v.trim().length) return v;
    } catch (e) {
      // ignore and continue
    }
  }

  return null;
};

export const getCandidateTestReports = async (req: Request, res: Response) => {
  try {
    const {
      page = '1',
      limit = '10',
      search = '',
      jobIds,
      customerIds,
      jobRoleIds,
      passed,
      testStatuses,
      statuses,
      sortBy = 'createdAt',
      order = 'desc',
      from,
      to,
    } = req.body;

    const pageNumber = Math.max(1, parseInt(page as string, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 10));
    const skip = (pageNumber - 1) * pageSize;
    const direction = (order as string).toLowerCase() === 'asc' ? 'asc' : 'desc';

    const reportWhere: any = {
      isActive: true,
    };

    // Handle date range
    if (from || to) {
      reportWhere.createdAt = {};
      if (from) reportWhere.createdAt.gte = new Date(from as string);
      if (to) reportWhere.createdAt.lte = new Date(to as string);
    }

    // Handle passed filter - convert from statuses if available
    if (statuses && Array.isArray(statuses) && statuses.length > 0) {
      const validStatuses = statuses.filter(s => ['PASS', 'FAIL', 'UNKNOWN'].includes(s));
      if (validStatuses.length > 0) {
        if (validStatuses.includes('PASS') && validStatuses.includes('FAIL')) {
          // Both PASS and FAIL - no filter needed
        } else if (validStatuses.includes('PASS')) {
          reportWhere.passed = true;
        } else if (validStatuses.includes('FAIL')) {
          reportWhere.passed = false;
        }
        // If only UNKNOWN is selected, we don't filter by passed
      }
    } else if (passed !== undefined) {
      if (passed === 'true' || passed === 'false' || passed === true || passed === false) {
        reportWhere.passed = passed === 'true' || passed === true;
      } else {
        return errorResponse(res, null, {}, 'Invalid passed value, must be true or false', HTTP_STATUS.BAD_REQUEST);
        return errorResponse(res, null, {}, 'Invalid passed value, must be true or false', HTTP_STATUS.BAD_REQUEST);
      }
    }

    const searchTerm = (search as string)?.trim();
    const searchFilters: any[] = [];

    if (searchTerm) {
      const s = searchTerm;
      searchFilters.push(
        { candidateJob: { candidate: { firstName: { contains: s, mode: 'insensitive' } } } },
        { candidateJob: { candidate: { lastName: { contains: s, mode: 'insensitive' } } } },
        { candidateJob: { candidate: { email: { contains: s, mode: 'insensitive' } } } },
        { candidateJob: { job: { jobRole: { name: { contains: s, mode: 'insensitive' } } } } },
        { candidateJob: { job: { customer: { name: { contains: s, mode: 'insensitive' } } } } },
      );
      if (isValidStatus(s)) {
        searchFilters.push({ candidateJob: { currentStatus: { status: { equals: s.toUpperCase() as any } } } });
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
          if (!reportWhere.candidateJob.job) reportWhere.candidateJob.job = {};
          reportWhere.candidateJob.job.customerId = { in: ids };
        }
      }
      if (jobRoleIds) {
        const ids = Array.isArray(jobRoleIds) ? jobRoleIds.filter(Boolean) : [jobRoleIds].filter(Boolean);
        if (ids.length > 0) {
          if (!reportWhere.candidateJob.job) reportWhere.candidateJob.job = {};
          reportWhere.candidateJob.job.jobRoleId = { in: ids };
        }
      }
    }

    if (searchFilters.length) {
      reportWhere.AND = reportWhere.AND || [];
      reportWhere.AND.push({ OR: searchFilters });
    }

    let orderBy: any = {};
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
      prisma.candidateTestReport.findMany({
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
      prisma.candidateTestReport.count({ where: reportWhere }),
    ]);

    const mapped = (reports as any[]).map(r => {
      const cj = r.candidateJob || {};
      const candidate = cj.candidate || {};
      const job = cj.job || {};
      const pdfUrl = extractPdfUrlFromReportData(r.reportData, r.pdf_report_url ?? r.pdfReportUrl ?? null);
      const testTaken: boolean = !!cj.testSentAt;

      let resolvedTestStatus: string | null = null
      const cjCurrentStatus = cj.currentStatus?.status;
      if (cjCurrentStatus) {
        resolvedTestStatus = String(cjCurrentStatus);
      } else {
        try {
          const rd = (typeof r.reportData === 'string') ? JSON.parse(r.reportData) : r.reportData;
          resolvedTestStatus = rd?.status || rd?.testStatus || rd?.result?.status || null;
        } catch (e) {
          resolvedTestStatus = null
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

    successResponse(res, {
      page: pageNumber,
      totalPages: Math.ceil(total / pageSize),
      totalItems: total,
      pageSize,
      hasNextPage: pageNumber < Math.ceil(total / pageSize),
      hasPrevPage: pageNumber > 1,
      reports: finalData,
    });
  } catch (error) {
    console.error('Error fetching candidate test reports:', error);
    errorResponse(res, error, 'Failed to fetch candidate test reports');
  }
};

export async function candidateTestStartedHandler(req: Request, res: Response) {
  try {
    const {
      accessKey,
      email,
      candidateInstanceId,
      startTime,
      rawWebhook,
    } = req.body || {};

    if (!accessKey || !email) {
      return errorResponse(res, {}, {}, "accessKey and email required", HTTP_STATUS.BAD_REQUEST);
    }

    const idem = req.header("X-Idempotency-Key") ?? `mtl:start:${accessKey}:${email}`;

    let candidateJob = await prisma.candidateJob.findFirst({
      where: {
        scheduleAccessKey: accessKey,
        isActive: true,
        candidate: { email, isActive: true },
      },
      include: { candidate: true },
    });

    if (!candidateJob && candidateInstanceId) {
      const report = await prisma.candidateTestReport.findFirst({
        where: { reportData: { path: ["candidate_instance_id"], equals: candidateInstanceId } }
      });
      if (report) {
        candidateJob = await prisma.candidateJob.findUnique({ where: { id: report.candidateJobId }, include: { candidate: true } });
        candidateJob = await prisma.candidateJob.findUnique({ where: { id: report.candidateJobId }, include: { candidate: true } });
      }
    }

    if (!candidateJob) {
      return errorResponse(res, {}, {}, "CandidateJob not found for accessKey+email", HTTP_STATUS.NOT_FOUND);
    }

    if (candidateJob.testSentAt) {
      return successResponse(res, { candidateJobId: candidateJob.id, alreadyStarted: true }, {}, "Already started", HTTP_STATUS.OK);
    }

    let startDate: Date;
    if (startTime) {
      const asNum = Number(startTime);
      if (!Number.isNaN(asNum) && String(startTime).length <= 13) {
        startDate = new Date(asNum * (String(asNum).length <= 10 ? 1000 : 1));
      } else {
        const parsed = new Date(String(startTime));
        startDate = isNaN(parsed.getTime()) ? new Date() : parsed;
      }
    } else {
      startDate = new Date();
    }

    const updated = await prisma.candidateJob.update({
      where: { id: candidateJob.id },
      data: {
        // status: "Test In Progress",
        testSentAt: startDate,
        updatedAt: new Date(),
      },
    });
    return successResponse(res, { candidateJobId: candidateJob.id, testStartedAt: updated.testSentAt }, {}, "Candidate marked as Test In Progress", HTTP_STATUS.OK);

  } catch (err: any) {
    console.error("candidateTestStartedHandler error:", err);
    return errorResponse(res, {}, { error: err?.message ?? String(err) }, "Failed to process test start", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
}

export const candidateTestReportExportCsv = async (req: Request, res: Response) => {
  try {
    const {
      search = '',
      jobIds,
      customerIds,
      jobRoleIds,
      passed,
      testStatuses,
      statuses,
      sortBy = 'createdAt',
      order = 'desc',
      from,
      to,
    } = req.query;

    // Parse array parameters from query strings
    const parseArrayParam = (param: any): string[] => {
      if (!param) return [];
      if (Array.isArray(param)) return param;
      if (typeof param === 'string') {
        try {
          // Try to parse as JSON array first
          const parsed = JSON.parse(param);
          return Array.isArray(parsed) ? parsed : [param];
        } catch {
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

    const direction = (order as string).toLowerCase() === 'asc' ? 'asc' : 'desc';

    const reportWhere: any = {
      isActive: true,
    };

    // Handle date range
    if (from || to) {
      reportWhere.createdAt = {};
      if (from) reportWhere.createdAt.gte = new Date(from as string);
      if (to) reportWhere.createdAt.lte = new Date(to as string);
    }

    // Handle passed filter - convert from statuses if available
    if (statusesArray.length > 0) {
      const validStatuses = statusesArray.filter(s => ['PASS', 'FAIL', 'UNKNOWN'].includes(s));
      if (validStatuses.length > 0) {
        if (validStatuses.includes('PASS') && validStatuses.includes('FAIL')) {
          // Both PASS and FAIL - no filter needed
        } else if (validStatuses.includes('PASS')) {
          reportWhere.passed = true;
        } else if (validStatuses.includes('FAIL')) {
          reportWhere.passed = false;
        }
        // If only UNKNOWN is selected, we don't filter by passed
      }
    } else if (passed !== undefined) {
      const passedStr = String(passed);
      if (passedStr === 'true' || passedStr === 'false') {
        reportWhere.passed = passedStr === 'true';
      } else {
        return errorResponse(res, null, {}, 'Invalid passed value, must be true or false', HTTP_STATUS.BAD_REQUEST);
      }
    }

    const searchTerm = (search as string)?.trim();
    const searchFilters: any[] = [];

    if (searchTerm) {
      const s = searchTerm;
      searchFilters.push(
        { candidateJob: { candidate: { firstName: { contains: s, mode: 'insensitive' } } } },
        { candidateJob: { candidate: { lastName: { contains: s, mode: 'insensitive' } } } },
        { candidateJob: { candidate: { email: { contains: s, mode: 'insensitive' } } } },
        { candidateJob: { job: { jobRole: { name: { contains: s, mode: 'insensitive' } } } } },
        { candidateJob: { job: { customer: { name: { contains: s, mode: 'insensitive' } } } } },
      );
      if (isValidStatus(s)) {
        searchFilters.push({ candidateJob: { currentStatus: { status: { equals: s.toUpperCase() as any } } } });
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
          if (!reportWhere.candidateJob.job) reportWhere.candidateJob.job = {};
          reportWhere.candidateJob.job.customerId = { in: ids };
        }
      }
      if (jobRoleIdsArray.length > 0) {
        const ids = jobRoleIdsArray.filter(Boolean);
        if (ids.length > 0) {
          if (!reportWhere.candidateJob.job) reportWhere.candidateJob.job = {};
          reportWhere.candidateJob.job.jobRoleId = { in: ids };
        }
      }
    }

    if (searchFilters.length) {
      reportWhere.AND = reportWhere.AND || [];
      reportWhere.AND.push({ OR: searchFilters });
    }

    let orderBy: any = {};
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
    const reports = await prisma.candidateTestReport.findMany({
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

    const mapped = (reports as any[]).map(r => {
      const cj = r.candidateJob || {};
      const candidate = cj.candidate || {};
      const job = cj.job || {};
      const pdfUrl = extractPdfUrlFromReportData(r.reportData, r.pdf_report_url ?? r.pdfReportUrl ?? null);
      const testTaken: boolean = !!cj.testSentAt;

      let resolvedTestStatus: string | null = null
      const cjCurrentStatus = cj.currentStatus?.status;
      if (cjCurrentStatus) {
        resolvedTestStatus = String(cjCurrentStatus);
      } else {
        try {
          const rd = (typeof r.reportData === 'string') ? JSON.parse(r.reportData) : r.reportData;
          resolvedTestStatus = rd?.status || rd?.testStatus || rd?.result?.status || null;
        } catch (e) {
          resolvedTestStatus = null
        }
      }
      return {
        candidateTestReportId: r.id,
        candidateJobId: r.candidateJobId,
        fullName: `${candidate.firstName || ''} ${candidate.lastName || ''}`.trim(),
        email: candidate.email || null,
        jobRole: job.jobRole ? job.jobRole.name : null,
        customer: job.customer ? job.customer.name : null,
        testTaken: testTaken ? 'Yes' : 'No',
        status: (r.passed === true) ? 'PASS' : (r.passed === false ? 'FAIL' : 'UNKNOWN'),
        testStatus: resolvedTestStatus || '',
        score: r.score ?? '',
        pdfReportUrl: pdfUrl || '',
        createdAt: r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-GB') : '',
        updatedAt: r.updatedAt ? new Date(r.updatedAt).toLocaleDateString('en-GB') : '',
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

    // Define CSV fields/columns
    const fields = [
      { label: 'Test Report ID', value: 'candidateTestReportId' },
      { label: 'Candidate Job ID', value: 'candidateJobId' },
      { label: 'Full Name', value: 'fullName' },
      { label: 'Email', value: 'email' },
      { label: 'Job Role', value: 'jobRole' },
      { label: 'Customer', value: 'customer' },
      { label: 'Test Taken', value: 'testTaken' },
      { label: 'Test Result', value: 'status' },
      { label: 'Test Status', value: 'testStatus' },
      { label: 'Score', value: 'score' },
      { label: 'PDF Report URL', value: 'pdfReportUrl' },
      { label: 'Created Date', value: 'createdAt' },
      { label: 'Updated Date', value: 'updatedAt' },
    ];

    // Generate CSV using json2csv Parser
    const parser = new Parser({ fields });
    const csv = parser.parse(finalData);

    // Generate filename with timestamp
    const timestamp = new Date().toISOString().split('T')[0];
    const filename = `candidate_test_reports_export_${timestamp}.csv`;

    // Set response headers
    res.header('Content-Type', 'text/csv; charset=utf-8');
    res.header('Content-Disposition', `attachment; filename="${filename}"`);

    // Add BOM for proper Excel encoding
    res.send('\uFEFF' + csv);

  } catch (error) {
    console.error('Error exporting candidate test reports CSV:', error);
    errorResponse(res, error, 'CSV export failed');
  }
};