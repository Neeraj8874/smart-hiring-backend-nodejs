import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { Parser } from 'json2csv';
import { updateCandidateJobStatus as updateCandidateJobStatusService } from '../../../services/candidateJobStatusService';

// Valid status values for CandidateJob
const VALID_STATUSES = ['APPLIED', 'TEST_SENT', 'TEST_COMPLETED', 'TEST_PASSED', 'TEST_FAILED', 'HIRED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'REJECTED', 'ON_HOLD', 'CLOSED'];

export const getAllCandidates = async (req: Request, res: Response) => {
  try {
    const {
      page = '1',
      limit = '10',
      search = '',
      jobId,
      countryId,
      customerId,
      jobRoleId,
      skillIds,
      sortBy = 'createdAt',
      order = 'desc',
      status,
    } = req.query;

    const pageNumber = parseInt(page as string, 10);
    const pageSize = parseInt(limit as string, 10);
    const skip = (pageNumber - 1) * pageSize;

    const candidateJobWhere: any = {
      isActive: true,
      deletedAt: null,
      candidate: {
        isActive: true,
        deletedAt: null,
      },
    };

    // 🔍 Search on candidate fields
    if (search) {
      const searchString = search as string;

      candidateJobWhere.OR = [
        {
          candidate: {
            OR: [
              { firstName: { contains: searchString, mode: 'insensitive' } },
              { lastName: { contains: searchString, mode: 'insensitive' } },
              { email: { contains: searchString, mode: 'insensitive' } },
              { phone: { contains: searchString, mode: 'insensitive' } },
            ],
          },
        },
        { status: { contains: searchString, mode: 'insensitive' } },
        {
          job: {
            OR: [
              { jobRole: { name: { contains: searchString, mode: 'insensitive' } } },
              { jobType: { name: { contains: searchString, mode: 'insensitive' } } },
              { country: { name: { contains: searchString, mode: 'insensitive' } } },
              { customer: { name: { contains: searchString, mode: 'insensitive' } } },
            ],
          },
        },
      ];
    }

    if (jobId) candidateJobWhere.jobId = jobId as string;
    if (status) {
      candidateJobWhere.currentStatus = {
        status: status as string
      };
    }

    // 🌍 Job relation filters
    if (countryId || customerId || skillIds || jobRoleId) {
      candidateJobWhere.job = {
        isActive: true,
      };

      if (countryId) {
        candidateJobWhere.job.countryId = countryId as string;
      }

      if (jobRoleId) {
        candidateJobWhere.job.jobRoleId = jobRoleId as string;
      }

      if (customerId) {
        candidateJobWhere.job.customerId = customerId as string;
      }

      if (skillIds) {
        const skillIdArray = (skillIds as string).split(',').map(id => id.trim());
        candidateJobWhere.job.jobSkills = {
          some: {
            isActive: true,
            skillId: { in: skillIdArray },
          },
        };
      }
    }

    // ✅ Advanced sorting
    let orderBy: any = {};
    const direction = (order as string).toLowerCase() === 'asc' ? 'asc' : 'desc';

    switch (sortBy) {
      case 'firstName':
      case 'lastName':
        orderBy = { candidate: { [sortBy]: direction } };
        break;
      case 'status':
      case 'createdAt':
      case 'updatedAt':
        orderBy = { [sortBy]: direction };
        break;
      case 'country':
        orderBy = { job: { country: { name: direction } } };
        break;
      case 'jobRole':
        orderBy = { job: { jobRole: { name: direction } } };
        break;
      case 'customer':
        orderBy = { job: { customer: { name: direction } } };
        break;
      default:
        orderBy = { createdAt: 'desc' };
    }

    // 🔁 Query
    const [candidateJobs, total] = await Promise.all([
      prisma.candidateJob.findMany({
        skip,
        take: pageSize,
        where: candidateJobWhere,
        orderBy,
        include: {
          currentStatus: {
            select: {
              id: true,
              status: true,
              createdAt: true,
            },
          },
          candidate: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
              isActive: true,
              createdAt: true,
              updatedAt: true,
            },
          },
          job: {
            select: {
              id: true,
              description: true,
              jobSummary: true,
              isActive: true,
              jobRole: { select: { id: true, name: true } },
              jobType: { select: { id: true, name: true } },
              country: { select: { id: true, name: true, currency: true, currencySymbol: true } },
              customer: { select: { id: true, name: true } },
              employmentType: { select: { id: true, name: true } },
              workingCondition: { select: { id: true, name: true } },
              jobSkills: {
                where: { isActive: true },
                select: {
                  id: true,
                  type: true,
                  skill: { select: { id: true, name: true } },
                  skillLevel: { select: { id: true, name: true, minExp: true, maxExp: true } },
                },
              },
              jobDetails: {
                select: {
                  id: true,
                  minSalary: true,
                  maxSalary: true,
                  workingConditionNote: true,
                  jobDetailQualifications: {
                    where: { isActive: true },
                    select: {
                      qualification: { select: { id: true, name: true } },
                    },
                  },
                },
              },
            },
          },
          resumes: {
            where: { isActive: true },
            select: {
              id: true,
              resumeUrl: true,
              parsedData: true,
              uploadedAt: true,
            },
            orderBy: { uploadedAt: 'desc' },
          },
          testReports: {
            where: { isActive: true },
            select: {
              id: true,
              reportData: true,
              score: true,
              passed: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
      prisma.candidateJob.count({ where: candidateJobWhere }),
    ]);

    const candidates = candidateJobs.map(candidateJob => ({
      candidateJobId: candidateJob.id,
      status: candidateJob.currentStatus?.status || 'APPLIED',
      testLink: candidateJob.testLink,
      testSentAt: candidateJob.testSentAt,
      testCompletedAt: candidateJob.testCompletedAt,
      appliedAt: candidateJob.createdAt,
      updatedAt: candidateJob.updatedAt,
      candidate: candidateJob.candidate,
      job: {
        ...candidateJob.job,
        skills: candidateJob.job?.jobSkills?.map((js: any) => ({
          id: js.skill.id,
          name: js.skill.name,
          type: js.type,
          level: js.skillLevel,
        })) || [],
        qualifications: candidateJob.job?.jobDetails?.jobDetailQualifications?.map((jdq: any) => ({
          id: jdq.qualification.id,
          name: jdq.qualification.name,
        })) || [],
      },
      resumes: candidateJob.resumes,
      testReports: candidateJob.testReports,
      latestTestScore: candidateJob.testReports?.[0]?.score ?? null,
      latestTestPassed: candidateJob.testReports?.[0]?.passed ?? null,
    }));

    successResponse(res, {
      page: pageNumber,
      totalPages: Math.ceil(total / pageSize),
      totalItems: total,
      pageSize,
      hasNextPage: pageNumber < Math.ceil(total / pageSize),
      hasPrevPage: pageNumber > 1,
      candidates,
    });
  } catch (error) {
    console.error('Error fetching candidates:', error);
    errorResponse(res, error, 'Failed to fetch candidates');
  }
};


// export const archiveCandidate = async (req: Request, res: Response): Promise<void> => {
//   const candidateId = req.params.id;

//   try {
//     const candidate = await prisma.candidate.findUnique({
//       where: { id: candidateId }
//     });

//     if (!candidate) {
//       errorResponse(res, {}, {}, 'Candidate not found', 404);
//       return;
//     }

//     const newIsActive = !candidate.isActive;

//     await prisma.$transaction(async (tx) => {
//       await tx.candidate.update({
//         where: { id: candidateId },
//         data: { isActive: newIsActive },
//       });

//       await tx.test.updateMany({
//         where: { candidateId },
//         data: { isActive: newIsActive },
//       });

//       const testIds = await tx.test.findMany({
//         where: { candidateId },
//         select: { id: true },
//       });

//       const testIdList = testIds.map(test => test.id);

//       if (testIdList.length > 0) {
//         await tx.reminder.updateMany({
//           where: { testId: { in: testIdList } },
//           data: { isActive: newIsActive },
//         });
//       }
//     });

//     successResponse(res, { candidateId, isActive: newIsActive }, {}, `Candidate ${newIsActive ? 'restored' : 'archived'} successfully`, 200);
//   } catch (error) {
//     console.error('Archive Candidate Error:', error);
//     errorResponse(res, error, 'Failed to archive candidate');
//   }
// };

// Export to CSV
export const exportCandidatesCsv = async (req: Request, res: Response) => {
  try {
    const {
      search = '',
      jobId,
      countryId,
      customerId,
      skillIds,
      status,
    } = req.query;

    // Build the same where clause as in getAllCandidates for consistency
    const candidateJobWhere: any = {
      isActive: true,
      deletedAt: null,
      candidate: {
        isActive: true,
        deletedAt: null,
      },
    };

    // Apply the same filters as getAllCandidates
    if (search) {
      candidateJobWhere.candidate.OR = [
        { firstName: { contains: search as string, mode: 'insensitive' } },
        { lastName: { contains: search as string, mode: 'insensitive' } },
        { email: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    if (jobId) {
      candidateJobWhere.jobId = jobId as string;
    }

    if (status) {
      candidateJobWhere.currentStatus = {
        status: status as string
      };
    }

    if (countryId || customerId || skillIds) {
      candidateJobWhere.job = {};

      if (countryId) {
        candidateJobWhere.job.countryId = countryId as string;
      }

      if (customerId) {
        candidateJobWhere.job.customerId = customerId as string;
      }

      if (skillIds) {
        const skillIdArray = (skillIds as string).split(',');
        candidateJobWhere.job.jobSkills = {
          some: {
            skillId: {
              in: skillIdArray,
            },
            isActive: true,
          },
        };
      }
    }

    // Fetch candidate job data with all necessary relations
    const candidateJobs = await prisma.candidateJob.findMany({
      where: candidateJobWhere,
      include: {
        currentStatus: {
          select: {
            id: true,
            status: true,
            createdAt: true,
          },
        },
        candidate: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        job: {
          select: {
            id: true,
            description: true,
            jobSummary: true,
            jobRole: {
              select: {
                name: true,
              },
            },
            jobType: {
              select: {
                name: true,
              },
            },
            country: {
              select: {
                name: true,
                currency: true,
                currencySymbol: true,
              },
            },
            customer: {
              select: {
                name: true,
              },
            },
            employmentType: {
              select: {
                name: true,
              },
            },
            workingCondition: {
              select: {
                name: true,
              },
            },
            jobSkills: {
              where: {
                isActive: true,
              },
              select: {
                type: true,
                skill: {
                  select: {
                    name: true,
                  },
                },
                skillLevel: {
                  select: {
                    name: true,
                    minExp: true,
                    maxExp: true,
                  },
                },
              },
            },
            jobDetails: {
              select: {
                minSalary: true,
                maxSalary: true,
                workingConditionNote: true,
                jobDetailQualifications: {
                  where: {
                    isActive: true,
                  },
                  select: {
                    qualification: {
                      select: {
                        name: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        resumes: {
          where: {
            isActive: true,
          },
          select: {
            resumeUrl: true,
            uploadedAt: true,
          },
          orderBy: {
            uploadedAt: 'desc',
          },
          take: 1, // Get only the latest resume
        },
        testReports: {
          where: {
            isActive: true,
          },
          select: {
            score: true,
            passed: true,
            createdAt: true,
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: 1, // Get only the latest test report
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Transform data for CSV export
    const csvData = candidateJobs.map(candidateJob => {
      const candidate = candidateJob.candidate;
      const job = candidateJob.job;
      const latestResume = candidateJob.resumes?.[0];
      const latestTestReport = candidateJob.testReports?.[0];

      // Extract skills information
      const primarySkills = job?.jobSkills
        ?.filter((js: any) => js.type === 'PRIMARY')
        ?.map((js: any) => `${js.skill.name} (${js.skillLevel.name})`)
        ?.join(', ') || '';

      const secondarySkills = job?.jobSkills
        ?.filter((js: any) => js.type === 'SECONDARY')
        ?.map((js: any) => `${js.skill.name} (${js.skillLevel.name})`)
        ?.join(', ') || '';

      // Extract qualifications
      const qualifications = job?.jobDetails?.jobDetailQualifications
        ?.map((jdq: any) => jdq.qualification.name)
        ?.join(', ') || '';

      // Format salary range
      const salaryRange = job?.jobDetails?.minSalary && job?.jobDetails?.maxSalary
        ? `${job.jobDetails.minSalary} - ${job.jobDetails.maxSalary} ${job.country?.currency || ''}`
        : job?.jobDetails?.minSalary
          ? `From ${job.jobDetails.minSalary} ${job.country?.currency || ''}`
          : job?.jobDetails?.maxSalary
            ? `Up to ${job.jobDetails.maxSalary} ${job.country?.currency || ''}`
            : '';

      return {
        // Candidate Information
        candidateId: candidate.id,
        firstName: candidate.firstName,
        lastName: candidate.lastName,
        fullName: `${candidate.firstName} ${candidate.lastName}`,
        email: candidate.email,
        phone: candidate.phone ?? '',

        // Application Information
        applicationStatus: candidateJob.currentStatus?.status || 'APPLIED',
        appliedAt: candidateJob.createdAt.toISOString(),
        testLink: candidateJob.testLink ?? '',
        testSentAt: candidateJob.testSentAt?.toISOString() ?? '',
        testCompletedAt: candidateJob.testCompletedAt?.toISOString() ?? '',

        // Job Information
        jobId: job?.id ?? '',
        jobRole: job?.jobRole?.name ?? '',
        jobType: job?.jobType?.name ?? '',
        country: job?.country?.name ?? '',
        customer: job?.customer?.name ?? '',
        employmentType: job?.employmentType?.name ?? '',
        workingCondition: job?.workingCondition?.name ?? '',
        salaryRange,
        workingConditionNote: job?.jobDetails?.workingConditionNote ?? '',

        // Skills and Qualifications
        primarySkills,
        secondarySkills,
        allSkills: `${primarySkills}${primarySkills && secondarySkills ? '; ' : ''}${secondarySkills}`,
        qualifications,

        // Resume Information
        resumeUrl: latestResume?.resumeUrl ?? '',
        resumeUploadedAt: latestResume?.uploadedAt?.toISOString() ?? '',

        // Test Information
        latestTestScore: latestTestReport?.score ?? '',
        latestTestPassed: latestTestReport?.passed !== undefined && latestTestReport?.passed !== null
          ? (latestTestReport.passed ? 'Yes' : 'No')
          : '',
        latestTestDate: latestTestReport?.createdAt?.toISOString() ?? '',

        // Timestamps
        candidateCreatedAt: candidate.createdAt.toISOString(),
        candidateUpdatedAt: candidate.updatedAt.toISOString(),
      };
    });

    // Define CSV fields/columns
    const fields = [
      // Basic Info
      { label: 'Candidate ID', value: 'candidateId' },
      { label: 'First Name', value: 'firstName' },
      { label: 'Last Name', value: 'lastName' },
      { label: 'Full Name', value: 'fullName' },
      { label: 'Email', value: 'email' },
      { label: 'Phone', value: 'phone' },

      // Application Info
      { label: 'Application Status', value: 'applicationStatus' },
      { label: 'Applied At', value: 'appliedAt' },
      { label: 'Test Link', value: 'testLink' },
      { label: 'Test Sent At', value: 'testSentAt' },
      { label: 'Test Completed At', value: 'testCompletedAt' },

      // Job Info
      { label: 'Job ID', value: 'jobId' },
      { label: 'Job Role', value: 'jobRole' },
      { label: 'Job Type', value: 'jobType' },
      { label: 'Country', value: 'country' },
      { label: 'Project', value: 'customer' },
      { label: 'Employment Type', value: 'employmentType' },
      { label: 'Working Condition', value: 'workingCondition' },
      { label: 'Salary Range', value: 'salaryRange' },
      { label: 'Working Condition Note', value: 'workingConditionNote' },

      // Skills & Qualifications
      { label: 'Primary Skills', value: 'primarySkills' },
      { label: 'Secondary Skills', value: 'secondarySkills' },
      { label: 'All Skills', value: 'allSkills' },
      { label: 'Qualifications', value: 'qualifications' },

      // Resume Info
      { label: 'Resume URL', value: 'resumeUrl' },
      { label: 'Resume Uploaded At', value: 'resumeUploadedAt' },

      // Test Info
      { label: 'Latest Test Score', value: 'latestTestScore' },
      { label: 'Latest Test Passed', value: 'latestTestPassed' },
      { label: 'Latest Test Date', value: 'latestTestDate' },

      // Timestamps
      { label: 'Candidate Created At', value: 'candidateCreatedAt' },
      { label: 'Candidate Updated At', value: 'candidateUpdatedAt' },
    ];

    // Generate CSV using json2csv Parser
    const parser = new Parser({ fields });
    const csv = parser.parse(csvData);

    // Generate filename with timestamp
    const timestamp = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
    const filename = `candidates_export_${timestamp}.csv`;

    // Set response headers
    res.header('Content-Type', 'text/csv; charset=utf-8');
    res.header('Content-Disposition', `attachment; filename="${filename}"`);

    // Add BOM for proper Excel encoding
    res.send('\uFEFF' + csv);

  } catch (error) {
    console.error('Error exporting candidates CSV:', error);
    errorResponse(res, error, 'CSV export failed');
  }
};


// GET All Candidates with Search, Filter, Sort Options
interface GetCandidatesRequest {
  // Pagination
  page?: number;
  limit?: number;

  // Search
  search?: string | string[];

  // Multi-select filters
  jobIds?: string[];
  countryIds?: string[];
  customerIds?: string[];
  jobRoleIds?: string[];
  jobTypeIds?: string[];
  skillIds?: string[];
  employmentTypeIds?: string[];
  workingConditionIds?: string[];
  statuses?: string[];
  qualificationIds?: string[];
  skillLevelIds?: string[];

  // Range filters
  minSalary?: number;
  maxSalary?: number;
  minSkillExp?: number;
  maxSkillExp?: number;

  // Boolean filters
  testPassed?: boolean;
  hasResume?: boolean;
  hasTestReport?: boolean;
  isActive?: boolean;
  isTestRequired?: boolean;

  // Date range filters
  appliedAfter?: string; // ISO date string
  appliedBefore?: string; // ISO date string
  testCompletedAfter?: string;
  testCompletedBefore?: string;
  testSentAfter?: string;
  testSentBefore?: string;

  // Skill type filter
  skillTypes?: ('PRIMARY' | 'SECONDARY')[];

  // Sorting
  sortBy?: string;
  order?: 'asc' | 'desc';

  // Additional options
  includeInactive?: boolean;
  fields?: string[]; // Select specific fields to return
}

export const fetchAllCandidates = async (req: Request, res: Response) => {
  try {
    // Default values with proper typing
    const params = req.method === 'GET' ? req.query : req.body;
    const {
      page = 1,
      limit = 10,
      search,
      jobIds = [],
      countryIds = [],
      customerIds = [],
      jobRoleIds = [],
      jobTypeIds = [],
      skillIds = [],
      employmentTypeIds = [],
      workingConditionIds = [],
      statuses = [],
      qualificationIds = [],
      skillLevelIds = [],
      minSalary,
      maxSalary,
      minSkillExp,
      maxSkillExp,
      testPassed,
      hasResume,
      hasTestReport,
      isActive = true,
      isTestRequired,
      appliedAfter,
      appliedBefore,
      testCompletedAfter,
      testCompletedBefore,
      testSentAfter,
      testSentBefore,
      skillTypes = [],
      sortBy = 'createdAt',
      order = 'desc',
      includeInactive = false,
      fields = [],
    }: GetCandidatesRequest = params;

    // Validation
    if (page < 1) {
      errorResponse(res, new Error('Page must be greater than 0'), 'Invalid pagination');
      return
    }

    if (limit > 100) {
      errorResponse(res, new Error('Limit cannot exceed 100'), 'Invalid limit');
      return
    }

    const pageNumber = Number(page);
    const pageSize = Number(limit);
    const skip = (pageNumber - 1) * pageSize;

    const candidateJobWhere: any = {
      isActive: includeInactive ? undefined : true,
      deletedAt: null,
      candidate: {
        isActive: includeInactive ? undefined : isActive,
        deletedAt: null,
      },
    };

    // 🔍 Enhanced Search with multiple terms (now supports array directly)
    if (search) {
      const searchTerms = Array.isArray(search)
        ? search.filter(term => term && term.trim().length > 0)
        : [search].filter(term => term && term.trim().length > 0);

      if (searchTerms.length > 0) {
        candidateJobWhere.OR = searchTerms.map(searchTerm => ({
          OR: [
            // Candidate fields
            {
              candidate: {
                OR: [
                  { firstName: { contains: searchTerm.trim(), mode: 'insensitive' } },
                  { lastName: { contains: searchTerm.trim(), mode: 'insensitive' } },
                  { email: { contains: searchTerm.trim(), mode: 'insensitive' } },
                  { phone: { contains: searchTerm.trim(), mode: 'insensitive' } },
                ],
              },
            },
            // Status field
            { currentStatus: { status: { contains: searchTerm.trim(), mode: 'insensitive' } } },
            // Job related fields
            {
              job: {
                OR: [
                  { jobRole: { name: { contains: searchTerm.trim(), mode: 'insensitive' } } },
                  { jobType: { name: { contains: searchTerm.trim(), mode: 'insensitive' } } },
                  { country: { name: { contains: searchTerm.trim(), mode: 'insensitive' } } },
                  { customer: { name: { contains: searchTerm.trim(), mode: 'insensitive' } } },
                  { employmentType: { name: { contains: searchTerm.trim(), mode: 'insensitive' } } },
                  { workingCondition: { name: { contains: searchTerm.trim(), mode: 'insensitive' } } },
                  { description: { contains: searchTerm.trim(), mode: 'insensitive' } },
                  { jobSummary: { contains: searchTerm.trim(), mode: 'insensitive' } },
                  // Search in job skills
                  {
                    jobSkills: {
                      some: {
                        isActive: true,
                        skill: { name: { contains: searchTerm.trim(), mode: 'insensitive' } },
                      },
                    },
                  },
                  // Search in qualifications through jobDetails
                  {
                    jobDetails: {
                      jobDetailQualifications: {
                        some: {
                          isActive: true,
                          qualification: { name: { contains: searchTerm.trim(), mode: 'insensitive' } },
                        },
                      },
                    },
                  },
                ],
              },
            },
          ],
        }));
      }
    }

    // 🎯 Array-based filters (now properly typed)
    if (jobIds.length > 0) {
      candidateJobWhere.jobId = { in: jobIds };
    }

    if (statuses.length > 0) {
      candidateJobWhere.currentStatus = {
        status: { in: statuses }
      };
    }

    // Date range filters
    if (appliedAfter || appliedBefore) {
      candidateJobWhere.createdAt = {};
      if (appliedAfter) candidateJobWhere.createdAt.gte = new Date(appliedAfter);
      if (appliedBefore) candidateJobWhere.createdAt.lte = new Date(appliedBefore);
    }

    if (testCompletedAfter || testCompletedBefore) {
      candidateJobWhere.testCompletedAt = {};
      if (testCompletedAfter) candidateJobWhere.testCompletedAt.gte = new Date(testCompletedAfter);
      if (testCompletedBefore) candidateJobWhere.testCompletedAt.lte = new Date(testCompletedBefore);
    }

    if (testSentAfter || testSentBefore) {
      candidateJobWhere.testSentAt = {};
      if (testSentAfter) candidateJobWhere.testSentAt.gte = new Date(testSentAfter);
      if (testSentBefore) candidateJobWhere.testSentAt.lte = new Date(testSentBefore);
    }

    // Test result filters
    if (testPassed !== undefined) {
      candidateJobWhere.testReports = {
        some: {
          isActive: true,
          passed: testPassed,
        },
      };
    }

    // Resume filter
    if (hasResume !== undefined) {
      if (hasResume) {
        candidateJobWhere.resumes = {
          some: { isActive: true },
        };
      } else {
        candidateJobWhere.resumes = { none: {} };
      }
    }

    // Test report filter
    if (hasTestReport !== undefined) {
      if (hasTestReport) {
        candidateJobWhere.testReports = {
          some: { isActive: true },
        };
      } else {
        candidateJobWhere.testReports = { none: {} };
      }
    }

    // 🌍 Job relation filters with proper array handling
    const hasJobFilters =
      countryIds.length > 0 ||
      customerIds.length > 0 ||
      jobRoleIds.length > 0 ||
      jobTypeIds.length > 0 ||
      skillIds.length > 0 ||
      employmentTypeIds.length > 0 ||
      workingConditionIds.length > 0 ||
      qualificationIds.length > 0 ||
      skillLevelIds.length > 0 ||
      skillTypes.length > 0 ||
      minSalary !== undefined ||
      maxSalary !== undefined ||
      minSkillExp !== undefined ||
      maxSkillExp !== undefined ||
      isTestRequired !== undefined;

    if (hasJobFilters) {
      candidateJobWhere.job = {
        ...candidateJobWhere.job,
        isActive: true,
        deletedAt: null,
      };

      if (countryIds.length > 0) {
        candidateJobWhere.job.countryId = { in: countryIds };
      }

      if (jobRoleIds.length > 0) {
        candidateJobWhere.job.jobRoleId = { in: jobRoleIds };
      }

      if (jobTypeIds.length > 0) {
        candidateJobWhere.job.jobTypeId = { in: jobTypeIds };
      }

      if (customerIds.length > 0) {
        candidateJobWhere.job.customerId = { in: customerIds };
      }

      if (employmentTypeIds.length > 0) {
        candidateJobWhere.job.employmentTypeId = { in: employmentTypeIds };
      }

      if (workingConditionIds.length > 0) {
        candidateJobWhere.job.workingConditionId = { in: workingConditionIds };
      }

      if (isTestRequired !== undefined) {
        candidateJobWhere.job.isTestRequired = isTestRequired;
      }

      // Skills filter with proper support for skill types and levels
      if (skillIds.length > 0 || skillLevelIds.length > 0 || skillTypes.length > 0) {
        const skillFilter: any = {
          some: {
            isActive: true,
          },
        };

        if (skillIds.length > 0) {
          skillFilter.some.skillId = { in: skillIds };
        }

        if (skillLevelIds.length > 0) {
          skillFilter.some.skillLevelId = { in: skillLevelIds };
        }

        if (skillTypes.length > 0) {
          skillFilter.some.type = { in: skillTypes };
        }

        candidateJobWhere.job.jobSkills = skillFilter;
      }

      // Skill experience range filter
      if (minSkillExp !== undefined || maxSkillExp !== undefined) {
        candidateJobWhere.job.jobSkills = {
          ...candidateJobWhere.job.jobSkills,
          some: {
            ...candidateJobWhere.job.jobSkills?.some,
            skillLevel: {
              AND: [
                ...(minSkillExp !== undefined ? [{ minExp: { gte: minSkillExp } }] : []),
                ...(maxSkillExp !== undefined ? [{ maxExp: { lte: maxSkillExp } }] : []),
              ],
            },
          },
        };
      }

      // Qualifications filter through jobDetails
      if (qualificationIds.length > 0) {
        candidateJobWhere.job.jobDetails = {
          jobDetailQualifications: {
            some: {
              isActive: true,
              qualificationId: { in: qualificationIds },
            },
          },
        };
      }

      // Salary range filter through jobDetails
      if (minSalary !== undefined || maxSalary !== undefined) {
        candidateJobWhere.job.jobDetails = {
          ...candidateJobWhere.job.jobDetails,
          AND: [
            ...(candidateJobWhere.job.jobDetails?.AND || []),
            ...(minSalary !== undefined ? [{ minSalary: { gte: minSalary } }] : []),
            ...(maxSalary !== undefined ? [{ maxSalary: { lte: maxSalary } }] : []),
          ],
        };
      }
    }

    // ✅ Enhanced sorting validation based on actual schema
    const validSortFields = [
      'firstName', 'lastName', 'email', 'status', 'createdAt', 'updatedAt',
      'testSentAt', 'testCompletedAt', 'country', 'jobRole', 'jobType', 'customer',
      'employmentType', 'workingCondition', 'minSalary', 'maxSalary'
    ];

    const safeSortBy = validSortFields.includes(sortBy) ? sortBy : 'createdAt';
    const safeOrder = order === 'asc' ? 'asc' : 'desc';

    let orderBy: any = {};
    switch (safeSortBy) {
      case 'firstName':
      case 'lastName':
      case 'email':
        orderBy = { candidate: { [safeSortBy]: safeOrder } };
        break;
      case 'status':
      case 'createdAt':
      case 'updatedAt':
      case 'testSentAt':
      case 'testCompletedAt':
        orderBy = { [safeSortBy]: safeOrder };
        break;
      case 'country':
        orderBy = { job: { country: { name: safeOrder } } };
        break;
      case 'jobRole':
        orderBy = { job: { jobRole: { name: safeOrder } } };
        break;
      case 'jobType':
        orderBy = { job: { jobType: { name: safeOrder } } };
        break;
      case 'customer':
        orderBy = { job: { customer: { name: safeOrder } } };
        break;
      case 'employmentType':
        orderBy = { job: { employmentType: { name: safeOrder } } };
        break;
      case 'workingCondition':
        orderBy = { job: { workingCondition: { name: safeOrder } } };
        break;
      case 'minSalary':
      case 'maxSalary':
        orderBy = { job: { jobDetails: { [safeSortBy]: safeOrder } } };
        break;
      default:
        orderBy = { createdAt: 'desc' };
    }

    // 🔁 Enhanced Query with proper includes based on schema
    const [candidateJobs, total, jobRoles, countries, customers] = await Promise.all([
      prisma.candidateJob.findMany({
        skip,
        take: pageSize,
        where: candidateJobWhere,
        orderBy,
        include: {
          currentStatus: {
            select: {
              id: true,
              status: true,
              createdAt: true,
            },
          },
          candidate: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
              isActive: true,
              createdAt: true,
              updatedAt: true,
            },
          },
          job: {
            select: {
              id: true,
              description: true,
              descriptionUrl: true,
              jobSummary: true,
              isActive: true,
              isTestRequired: true,
              createdAt: true,
              jobRole: {
                select: {
                  id: true,
                  name: true,
                  isActive: true,
                }
              },
              jobType: {
                select: {
                  id: true,
                  name: true,
                  isActive: true,
                }
              },
              country: {
                select: {
                  id: true,
                  name: true,
                  currency: true,
                  currencySymbol: true,
                  isActive: true,
                }
              },
              customer: {
                select: {
                  id: true,
                  name: true,
                  isActive: true,
                }
              },
              employmentType: {
                select: {
                  id: true,
                  name: true,
                  isActive: true,
                }
              },
              workingCondition: {
                select: {
                  id: true,
                  name: true,
                  isActive: true,
                }
              },
              // Job skills with proper relations
              jobSkills: {
                where: { isActive: true },
                select: {
                  id: true,
                  type: true, // PRIMARY or SECONDARY
                  skill: {
                    select: {
                      id: true,
                      name: true,
                      isActive: true,
                    }
                  },
                  skillLevel: {
                    select: {
                      id: true,
                      name: true,
                      minExp: true,
                      maxExp: true,
                      isActive: true,
                    }
                  },
                },
                orderBy: { type: 'asc' },
              },
              // Job details with qualifications
              jobDetails: {
                select: {
                  id: true,
                  minSalary: true,
                  maxSalary: true,
                  workingConditionNote: true,
                  isActive: true,
                  // Job detail qualifications
                  jobDetailQualifications: {
                    where: { isActive: true },
                    select: {
                      id: true,
                      qualification: {
                        select: {
                          id: true,
                          name: true,
                          isActive: true,
                        }
                      },
                    },
                  },
                },
              },
            },
          },
          resumes: {
            where: { isActive: true },
            select: {
              id: true,
              resumeUrl: true,
              parsedData: true,
              uploadedAt: true,
            },
            orderBy: { uploadedAt: 'desc' },
          },
          testReports: {
            where: { isActive: true },
            select: {
              id: true,
              reportData: true,
              score: true,
              passed: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
      prisma.candidateJob.count({ where: candidateJobWhere }),

      // Unique jobRole
      prisma.jobRole.findMany({
        where: {
          jobs: { some: { candidateJobs: { some: candidateJobWhere } } }
        },
        distinct: ["id"],
        select: { id: true, name: true }
      }),

      // Unique Countries
      prisma.country.findMany({
        where: {
          jobs: { some: { candidateJobs: { some: candidateJobWhere } } }
        },
        distinct: ["id"],
        select: { id: true, name: true }
      }),

      //  Unique Projects
      prisma.customer.findMany({
        where: {
          jobs: { some: { candidateJobs: { some: candidateJobWhere } } }
        },
        distinct: ["id"],
        select: { id: true, name: true }
      })

    ]);

    // 📊 Enhanced candidate mapping based on actual schema
    const candidates = candidateJobs.map(candidateJob => {
      const latestTestReport = candidateJob.testReports?.[0];
      const latestResume = candidateJob.resumes?.[0];

      return {
        candidateJobId: candidateJob.id,
        status: candidateJob.currentStatus?.status || 'APPLIED',
        testLink: candidateJob.testLink,
        testSentAt: candidateJob.testSentAt,
        testCompletedAt: candidateJob.testCompletedAt,
        appliedAt: candidateJob.createdAt,
        updatedAt: candidateJob.updatedAt,

        candidate: candidateJob.candidate ? {
          ...candidateJob.candidate,
          fullName: `${candidateJob.candidate.firstName} ${candidateJob.candidate.lastName}`.trim(),
        } : null,

        job: candidateJob.job ? {
          ...candidateJob.job,
          // Transform skills based on actual schema
          skills: candidateJob.job?.jobSkills?.map((js: any) => ({
            id: js.skill.id,
            name: js.skill.name,
            type: js.type, // PRIMARY or SECONDARY
            level: js.skillLevel ? {
              id: js.skillLevel.id,
              name: js.skillLevel.name,
              minExp: js.skillLevel.minExp,
              maxExp: js.skillLevel.maxExp,
              experienceRange: js.skillLevel.minExp && js.skillLevel.maxExp
                ? `${js.skillLevel.minExp}-${js.skillLevel.maxExp} years`
                : null,
            } : null,
          })) || [],

          // Transform qualifications based on actual schema
          qualifications: candidateJob.job?.jobDetails?.jobDetailQualifications?.map((jdq: any) => ({
            id: jdq.qualification.id,
            name: jdq.qualification.name,
            isActive: jdq.qualification.isActive,
          })) || [],

          // Salary range from jobDetails
          salaryRange: candidateJob.job?.jobDetails ? {
            min: candidateJob.job.jobDetails.minSalary,
            max: candidateJob.job.jobDetails.maxSalary,
            currency: candidateJob.job.country?.currency,
            currencySymbol: candidateJob.job.country?.currencySymbol,
            formatted: candidateJob.job.jobDetails.minSalary && candidateJob.job.jobDetails.maxSalary
              ? `${candidateJob.job.country?.currencySymbol || ''}${candidateJob.job.jobDetails.minSalary} - ${candidateJob.job.country?.currencySymbol || ''}${candidateJob.job.jobDetails.maxSalary}`
              : null,
          } : null,
        } : null,

        resumes: candidateJob.resumes || [],
        testReports: candidateJob.testReports || [],

        // Computed fields
        latestTestScore: latestTestReport?.score ?? null,
        latestTestPassed: latestTestReport?.passed ?? null,
        hasResume: (candidateJob.resumes?.length || 0) > 0,
        hasTestReport: (candidateJob.testReports?.length || 0) > 0,
        latestResumeDate: latestResume?.uploadedAt ?? null,
        daysSinceApplied: Math.floor((Date.now() - new Date(candidateJob.createdAt).getTime()) / (1000 * 60 * 60 * 24)),

        // Test requirement info
        isTestRequired: candidateJob.job?.isTestRequired ?? false,
        testStatus: candidateJob.testSentAt && candidateJob.testCompletedAt ? 'completed' :
          candidateJob.testSentAt ? 'sent' :
            candidateJob.job?.isTestRequired ? 'pending' : 'not_required',
      };
    });

    // 📈 Response with detailed metadata
    successResponse(res, {
      pagination: {
        page: pageNumber,
        limit: pageSize,
        totalPages: Math.ceil(total / pageSize),
        totalItems: total,
        hasNextPage: pageNumber < Math.ceil(total / pageSize),
        hasPrevPage: pageNumber > 1,
      },

      appliedFilters: {
        search: Array.isArray(search) ? search : (search ? [search] : []),
        jobIds: jobIds || [],
        countryIds: countryIds || [],
        customerIds: customerIds || [],
        jobRoleIds: jobRoleIds || [],
        jobTypeIds: jobTypeIds || [],
        skillIds: skillIds || [],
        employmentTypeIds: employmentTypeIds || [],
        workingConditionIds: workingConditionIds || [],
        statuses: statuses || [],
        qualificationIds: qualificationIds || [],
        skillLevelIds: skillLevelIds || [],
        skillTypes: skillTypes || [],
        salaryRange: {
          min: minSalary || null,
          max: maxSalary || null,
        },
        skillExperienceRange: {
          min: minSkillExp || null,
          max: maxSkillExp || null,
        },
        dateRanges: {
          applied: {
            after: appliedAfter || null,
            before: appliedBefore || null,
          },
          testCompleted: {
            after: testCompletedAfter || null,
            before: testCompletedBefore || null,
          },
          testSent: {
            after: testSentAfter || null,
            before: testSentBefore || null,
          },
        },
        booleanFilters: {
          testPassed,
          hasResume,
          hasTestReport,
          isActive,
          isTestRequired,
          includeInactive,
        },
      },

      sorting: {
        sortBy: safeSortBy,
        order: safeOrder,
      },

      candidates,
      filters: {
        jobRoles,
        countries,
        customers
      }
    });
  } catch (error) {
    console.error('Error fetching candidates:', error);
    errorResponse(res, error, 'Failed to fetch candidates');
  }
};

// Fetch All Candidates by Job ID
export const fetchAllCandidatesByJobId = async (req: Request, res: Response) => {
  try {
    const { jobId } = req.params;
    const {
      page = '1',
      limit = '10',
      search = '',
      status,
      sortBy = 'createdAt',
      order = 'desc',
      testPassed,
      hasResume,
      hasTestReport,
      appliedAfter,
      appliedBefore,
      testCompletedAfter,
      testCompletedBefore,
      testSentAfter,
      testSentBefore,
    } = req.query;

    // Validate jobId
    if (!jobId) {
      errorResponse(res, {}, {}, 'Job ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Check if job exists
    const job = await prisma.job.findUnique({
      where: { id: jobId, isActive: true },
      include: {
        jobRole: true,
        jobType: true,
        country: true,
        customer: true,
        employmentType: true,
        workingCondition: true,
        currentStatus: true,
      }
    });

    if (!job) {
      errorResponse(res, {}, {}, 'Job not found or inactive', HTTP_STATUS.NOT_FOUND);
      return;
    }

    const pageNumber = parseInt(page as string, 10);
    const pageSize = parseInt(limit as string, 10);
    const skip = (pageNumber - 1) * pageSize;

    // Build where clause for candidate jobs
    const whereClause: any = {
      jobId: jobId,
      isActive: true,
      deletedAt: null,
      candidate: {
        isActive: true,
        deletedAt: null,
      },
    };

    // Search functionality
    if (search && typeof search === 'string') {
      whereClause.OR = [
        {
          candidate: {
            OR: [
              { firstName: { contains: search, mode: 'insensitive' } },
              { lastName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          },
        },
        { currentStatus: { status: { contains: search, mode: 'insensitive' } } },
      ];
    }

    // Status filter
    if (status && typeof status === 'string') {
      whereClause.currentStatus = {
        status: status
      };
    }

    // Date range filters
    if (appliedAfter || appliedBefore) {
      whereClause.createdAt = {};
      if (appliedAfter) whereClause.createdAt.gte = new Date(appliedAfter as string);
      if (appliedBefore) whereClause.createdAt.lte = new Date(appliedBefore as string);
    }

    if (testSentAfter || testSentBefore) {
      whereClause.testSentAt = {};
      if (testSentAfter) whereClause.testSentAt.gte = new Date(testSentAfter as string);
      if (testSentBefore) whereClause.testSentAt.lte = new Date(testSentBefore as string);
    }

    if (testCompletedAfter || testCompletedBefore) {
      whereClause.testCompletedAt = {};
      if (testCompletedAfter) whereClause.testCompletedAt.gte = new Date(testCompletedAfter as string);
      if (testCompletedBefore) whereClause.testCompletedAt.lte = new Date(testCompletedBefore as string);
    }

    // Sorting
    let orderBy: any = {};
    const direction = (order as string).toLowerCase() === 'asc' ? 'asc' : 'desc';

    switch (sortBy) {
      case 'createdAt':
      case 'updatedAt':
      case 'status':
      case 'testSentAt':
      case 'testCompletedAt':
        orderBy[sortBy as string] = direction;
        break;
      case 'candidateName':
        orderBy.candidate = { firstName: direction };
        break;
      case 'candidateEmail':
        orderBy.candidate = { email: direction };
        break;
      default:
        orderBy.createdAt = 'desc';
    }

    // Fetch candidate jobs with pagination
    const [candidateJobs, total] = await Promise.all([
      prisma.candidateJob.findMany({
        where: whereClause,
        skip,
        take: pageSize,
        orderBy,
        include: {
          currentStatus: {
            select: {
              id: true,
              status: true,
              createdAt: true,
            },
          },
          candidate: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
              isActive: true,
              createdAt: true,
              updatedAt: true,
            }
          },
          job: {
            select: {
              id: true,
              description: true,
              jobSummary: true,
              isTestRequired: true,
              jobRole: { select: { id: true, name: true } },
              jobType: { select: { id: true, name: true } },
              country: { select: { id: true, name: true } },
              customer: { select: { id: true, name: true } },
              employmentType: { select: { id: true, name: true } },
              workingCondition: { select: { id: true, name: true } },
              currentStatus: { select: { id: true, status: true } },
            },
          },
          resumes: {
            where: { isActive: true },
            select: {
              id: true,
              resumeUrl: true,
              uploadedAt: true,
              parsedData: true,
            },
            orderBy: { uploadedAt: 'desc' }
          },
          testReports: {
            where: { isActive: true },
            select: {
              id: true,
              score: true,
              passed: true,
              reportData: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' }
          },
        }
      }),
      prisma.candidateJob.count({ where: whereClause })
    ]);

    // Process candidates with computed fields
    const candidates = candidateJobs.map(candidateJob => {
      const latestResume = candidateJob.resumes[0];
      const latestTestReport = candidateJob.testReports[0];

      return {
        id: candidateJob.id,
        candidateId: candidateJob.candidate.id,
        firstName: candidateJob.candidate.firstName,
        lastName: candidateJob.candidate.lastName,
        email: candidateJob.candidate.email,
        phone: candidateJob.candidate.phone,
        status: candidateJob.currentStatus?.status || 'APPLIED',
        testLink: candidateJob.testLink,
        testSentAt: candidateJob.testSentAt,
        testCompletedAt: candidateJob.testCompletedAt,
        appliedAt: candidateJob.createdAt,
        updatedAt: candidateJob.updatedAt,

        // Job information
        job: {
          id: job.id,
          jobId: (job as any).jobId,
          description: job.description,
          jobSummary: job.jobSummary,
          isTestRequired: job.isTestRequired,
          jobRole: job.jobRole,
          jobType: job.jobType,
          country: job.country,
          customer: job.customer,
          employmentType: job.employmentType,
          workingCondition: job.workingCondition,
          currentStatus: job.currentStatus,
        },

        // Resume information
        resumes: candidateJob.resumes,
        latestResume: latestResume ? {
          id: latestResume.id,
          resumeUrl: latestResume.resumeUrl,
          uploadedAt: latestResume.uploadedAt,
          parsedData: latestResume.parsedData,
        } : null,

        // Test information
        testReports: candidateJob.testReports,
        latestTestReport: latestTestReport ? {
          id: latestTestReport.id,
          score: latestTestReport.score,
          passed: latestTestReport.passed,
          reportData: latestTestReport.reportData,
          createdAt: latestTestReport.createdAt,
        } : null,

        // Computed fields
        latestTestScore: latestTestReport?.score ?? null,
        latestTestPassed: latestTestReport?.passed ?? null,
        hasResume: candidateJob.resumes.length > 0,
        hasTestReport: candidateJob.testReports.length > 0,
        latestResumeDate: latestResume?.uploadedAt ?? null,
        daysSinceApplied: Math.floor((Date.now() - new Date(candidateJob.createdAt).getTime()) / (1000 * 60 * 60 * 24)),

        // Test status
        testStatus: candidateJob.testSentAt && candidateJob.testCompletedAt ? 'completed' :
          candidateJob.testSentAt ? 'sent' :
            job.isTestRequired ? 'pending' : 'not_required',
      };
    });

    // Apply additional filters
    let filteredCandidates = candidates;

    if (testPassed !== undefined) {
      filteredCandidates = filteredCandidates.filter(c => 
        testPassed === 'true' ? c.latestTestPassed === true : c.latestTestPassed === false
      );
    }

    if (hasResume !== undefined) {
      filteredCandidates = filteredCandidates.filter(c => 
        hasResume === 'true' ? c.hasResume : !c.hasResume
      );
    }

    if (hasTestReport !== undefined) {
      filteredCandidates = filteredCandidates.filter(c => 
        hasTestReport === 'true' ? c.hasTestReport : !c.hasTestReport
      );
    }

    // Recalculate total after filtering
    const filteredTotal = filteredCandidates.length;

    successResponse(res, {
      job: {
        id: job.id,
        jobId: (job as any).jobId,
        description: job.description,
        jobSummary: job.jobSummary,
        isTestRequired: job.isTestRequired,
        jobRole: job.jobRole,
        jobType: job.jobType,
        country: job.country,
        customer: job.customer,
        employmentType: job.employmentType,
        workingCondition: job.workingCondition,
        currentStatus: job.currentStatus,
      },
      pagination: {
        page: pageNumber,
        limit: pageSize,
        totalPages: Math.ceil(filteredTotal / pageSize),
        totalItems: filteredTotal,
        hasNextPage: pageNumber < Math.ceil(filteredTotal / pageSize),
        hasPrevPage: pageNumber > 1,
      },
      appliedFilters: {
        search: search || '',
        status: status || '',
        testPassed,
        hasResume,
        hasTestReport,
        dateRanges: {
          applied: {
            after: appliedAfter || null,
            before: appliedBefore || null,
          },
          testCompleted: {
            after: testCompletedAfter || null,
            before: testCompletedBefore || null,
          },
          testSent: {
            after: testSentAfter || null,
            before: testSentBefore || null,
          },
        },
      },
      sorting: {
        sortBy: sortBy as string,
        order: order as string,
      },
      candidates: filteredCandidates,
      summary: {
        totalCandidates: filteredTotal,
        candidatesWithResumes: filteredCandidates.filter(c => c.hasResume).length,
        candidatesWithTestReports: filteredCandidates.filter(c => c.hasTestReport).length,
        candidatesWithPassedTests: filteredCandidates.filter(c => c.latestTestPassed === true).length,
        candidatesByStatus: filteredCandidates.reduce((acc, c) => {
          acc[c.status] = (acc[c.status] || 0) + 1;
          return acc;
        }, {} as Record<string, number>),
      }
    }, {}, 'Candidates fetched successfully for job');

  } catch (error) {
    console.error('Error fetching candidates by job ID:', error);
    errorResponse(res, {}, error, 'Failed to fetch candidates for job', HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

/**
 * Update CandidateJob status
 */
export const updateCandidateStatus = async (req: Request, res: Response) => {
  try {
    const { candidateJobId } = req.params;
    const { status, notes } = req.body;

    // Validate required fields
    if (!candidateJobId) {
      errorResponse(res, {}, {}, 'CandidateJob ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!status) {
      errorResponse(res, {}, {}, 'Status is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Validate status enum
    if (!VALID_STATUSES.includes(status)) {
      errorResponse(res, {}, {}, 'Invalid status value', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Get user ID from request (assuming it's set by auth middleware)
    const userId = req.user?.id;
    if (!userId) {
      errorResponse(res, {}, {}, 'User not authenticated', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    const updatedCandidateJob = await updateCandidateJobStatusService({
      candidateJobId,
      status,
      updatedById: userId,
      notes,
    });

    successResponse(
      res,
      updatedCandidateJob,
      {},
      'CandidateJob status updated successfully',
      HTTP_STATUS.OK
    );
  } catch (error: any) {
    console.error('Error updating CandidateJob status:', error);
    errorResponse(
      res,
      {},
      error,
      error.message || 'Failed to update CandidateJob status',
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
};