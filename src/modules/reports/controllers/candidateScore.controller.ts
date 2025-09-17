import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';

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
      jobId,
      customerId,
      jobRoleId,
      passed,
      testStatus,
      sortBy = 'createdAt',
      order = 'desc',
      from,
      to,
    } = req.query;

    const pageNumber = Math.max(1, parseInt(page as string, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 10));
    const skip = (pageNumber - 1) * pageSize;
    const direction = (order as string).toLowerCase() === 'asc' ? 'asc' : 'desc';

    const reportWhere: any = {
      isActive: true,
    };

    if (from || to) {
      reportWhere.createdAt = {};
      if (from) reportWhere.createdAt.gte = new Date(from as string);
      if (to) reportWhere.createdAt.lte = new Date(to as string);
    }

    if (passed !== undefined) {
      if (passed === 'true' || passed === 'false') {
        reportWhere.passed = passed === 'true';
      } else {
        return errorResponse(res, null, {}, 'Invalid passed value, must be true or false', HTTP_STATUS.BAD_REQUEST);
      }
    }

    const doFilterTestStatus = !!testStatus;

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

    if (jobId || customerId || jobRoleId) {
      reportWhere.candidateJob = { isActive: true };
      if (jobId) reportWhere.candidateJob.jobId = jobId as string;
      if (customerId) reportWhere.candidateJob.job = { customerId: customerId as string };
      if (jobRoleId) {
        if (!reportWhere.candidateJob.job) reportWhere.candidateJob.job = {};
        reportWhere.candidateJob.job.jobRoleId = jobRoleId as string;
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
    if (testStatus && doFilterTestStatus) {
      const want = (testStatus as string).toLowerCase();
      finalData = mapped.filter(item => {
        const ts = (item.testStatus || '').toString().toLowerCase();
        return ts === want;
      });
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