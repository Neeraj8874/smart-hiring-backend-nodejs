import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { successResponse, errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { Parser } from 'json2csv';

const prisma = new PrismaClient();

// New function to get all candidates with comprehensive data
export const getAllCandidates = async (req: Request, res: Response) => {
  console.log("getAllCandidates (with search)");
  try {
    const {
      search,
      page = 1,
      limit = 10
    } = req.query;

    const pageNum = parseInt(page as string) || 1;
    const limitNum = parseInt(limit as string) || 10;
    const offset = (pageNum - 1) * limitNum;

    // Build where clause for search
    // Search functionality supports:
    // - name: candidate first name or last name
    // - email: candidate email
    // - customer.name: customer name
    // - customer.project.name: project name
    const whereClause: any = {};

    if (search) {
      whereClause.OR = [
        // Search by candidate name
        { firstName: { contains: search as string, mode: 'insensitive' } },
        { lastName: { contains: search as string, mode: 'insensitive' } },
        { email: { contains: search as string, mode: 'insensitive' } },
        // Search by customer name through candidateJobs
        {
          candidateJobs: {
            some: {
              job: {
                customer: {
                  name: { contains: search as string, mode: 'insensitive' }
                }
              }
            }
          }
        },
        // Search by project name through candidateJobs
        {
          candidateJobs: {
            some: {
              job: {
                customer: {
                  projects: {
                    some: {
                      name: { contains: search as string, mode: 'insensitive' }
                    }
                  }
                }
              }
            }
          }
        },
        // Search by candidate job status
        {
          candidateJobs: {
            some: {
              statuses: {
                some: {
                  status: search as any // Must match CandidateJobStatusValue enum
                }
              }
            }
          }
        }
      ];
    }

    // Fetch candidates with selected details
    const [candidates, totalCount] = await Promise.all([
      prisma.candidate.findMany({
        where: whereClause,
        include: {
          candidateJobs: {
            include: {
              job: {
                include: {
                  jobRole: true,
                  jobType: true,
                  country: true,
                  customer: {
                    include: {
                      projects: true
                    }
                  },
                  employmentType: true,
                  workingCondition: true,
                  currentStatus: true
                }
              },
              currentStatus: true,
              statuses: true,
              resumes: true,
              testReports: true,
              offerLetters: true
            }
          }
        },
        orderBy: { createdAt: "desc" },
        skip: offset,
        take: limitNum
      }),
      prisma.candidate.count({ where: whereClause })
    ]);

    // Transform data to match frontend expectations
    const results = candidates.map((candidate: any) => ({
      id: candidate.id,
      firstName: candidate.firstName,
      lastName: candidate.lastName,
      email: candidate.email,
      phone: candidate.phone,
      isActive: candidate.isActive,
      createdAt: candidate.createdAt,
      updatedAt: candidate.updatedAt,
      deletedAt: candidate.deletedAt,
      candidateJobs: candidate.candidateJobs.map((cj: any) => ({
        id: cj.id,
        candidateId: cj.candidateId,
        jobId: cj.jobId,
        currentStatusId: cj.currentStatusId,
        testLink: cj.testLink,
        testSentAt: cj.testSentAt,
        testCompletedAt: cj.testCompletedAt,
        createdAt: cj.createdAt,
        updatedAt: cj.updatedAt,
        deletedAt: cj.deletedAt,
        isActive: cj.isActive,
        scheduleAccessKey: cj.scheduleAccessKey,
        job: {
          id: cj.job.id,
          jobId: cj.job.jobId,
          description: cj.job.description,
          jobSummary: cj.job.jobSummary,
          isTestRequired: cj.job.isTestRequired,
          openPositions: cj.job.openPositions,
          isActive: cj.job.isActive,
          createdAt: cj.job.createdAt,
          updatedAt: cj.job.updatedAt,
          deletedAt: cj.job.deletedAt,
          jobRole: cj.job.jobRole,
          country: cj.job.country,
          jobType: cj.job.jobType,
          customer: cj.job.customer,
          employmentType: cj.job.employmentType,
          workingCondition: cj.job.workingCondition,
          currentStatus: cj.job.currentStatus
        },
        currentStatus: cj.currentStatus || null,
        statuses: cj.statuses || [],
        resumes: cj.resumes || [],
        testReports: cj.testReports.map((tr: any) => ({
          id: tr.id,
          candidateJobId: tr.candidateJobId,
          reportData: tr.reportData,
          score: tr.score,
          passed: tr.passed,
          createdAt: tr.createdAt,
          updatedAt: tr.updatedAt,
          isActive: tr.isActive
        })),
        offerLetters: cj.offerLetters || []
      })),
      status: 'APPLIED' // Default status for backward compatibility
    }));

    const totalPages = Math.ceil(totalCount / limitNum);

    return successResponse(res, {
      totalRecords: totalCount,
      page: pageNum,
      pageSize: limitNum,
      totalPages,
      results
    });

  } catch (error) {
    console.error("Error in getAllCandidates:", error);
    return errorResponse(
      res,
      {},
      error,
      "Failed to fetch candidate data",
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
};

// Export Candidates to CSV
export const exportCandidateCsv = async (req: Request, res: Response) => {
  try {
    const {
      search = '',
      customerId,
      jobTypeId,
      status,
      isActive = 'true'
    } = req.query;

    // Build where clause for candidate search
    const whereClause: any = {
      isActive: isActive === 'true'
    };

    // Apply search filter
    if (search) {
      whereClause.OR = [
        // Search by candidate name
        { firstName: { contains: search as string, mode: 'insensitive' } },
        { lastName: { contains: search as string, mode: 'insensitive' } },
        { email: { contains: search as string, mode: 'insensitive' } },
        // Search by customer name through candidateJobs
        {
          candidateJobs: {
            some: {
              job: {
                customer: {
                  name: { contains: search as string, mode: 'insensitive' }
                }
              }
            }
          }
        },
        // Search by project name through candidateJobs
        {
          candidateJobs: {
            some: {
              job: {
                customer: {
                  projects: {
                    some: {
                      name: { contains: search as string, mode: 'insensitive' }
                    }
                  }
                }
              }
            }
          }
        }
      ];
    }

    // Fetch candidates with all related data for CSV export
    const candidates = await prisma.candidate.findMany({
      where: whereClause,
      include: {
        candidateJobs: {
          where: {
            isActive: true,
            ...(customerId ? {
              job: {
                customerId: customerId as string
              }
            } : {}),
            ...(jobTypeId ? {
              job: {
                jobTypeId: jobTypeId as string
              }
            } : {}),
            ...(status ? {
              currentStatus: {
                status: status as string
              }
            } : {})
          },
          include: {
            job: {
              include: {
                jobType: {
                  select: {
                    name: true
                  }
                },
                customer: {
                  select: {
                    name: true,
                    projects: {
                      select: {
                        name: true
                      }
                    }
                  }
                }
              }
            },
            currentStatus: {
              select: {
                status: true
              }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    // Transform data for CSV export - Only include required fields
    const csvData = candidates
      .filter((candidate: any) => candidate.candidateJobs.length > 0) // Only candidates with job applications
      .flatMap((candidate: any) => 
        candidate.candidateJobs.map((candidateJob: any) => {
          // Get project names
          const projectNames = candidateJob.job.customer?.projects
            ?.map((project:any) => project.name)
            ?.join(', ') || '';

          return {
            // Required columns for Candidate Reports CSV
            candidateName: `${candidate.firstName || ''} ${candidate.lastName || ''}`.trim() || 'Unknown Candidate',
            email: candidate.email || '',
            customer: candidateJob.job.customer?.name || '',
            project: projectNames,
            workType: candidateJob.job.jobType?.name || '',
            testStatus: candidateJob.currentStatus?.status || 'APPLIED'
          };
        })
      );

    // Define CSV fields/columns - Only include required columns for Candidate Reports
    const fields = [
      { label: 'Candidate Name', value: 'candidateName' },
      { label: 'Email', value: 'email' },
      { label: 'Customer', value: 'customer' },
      { label: 'Project', value: 'project' },
      { label: 'WorkType', value: 'workType' },
      { label: 'Test Status', value: 'testStatus' }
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

