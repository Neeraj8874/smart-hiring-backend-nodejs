import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { successResponse, errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { Parser } from 'json2csv';

const prisma = new PrismaClient();

// New function to get all candidates with comprehensive data
export const getAllCandidates = async (req: Request, res: Response) => {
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
      const searchTerm = search as string;
      const searchConditions = [
        // Search by candidate name
        { firstName: { contains: searchTerm, mode: 'insensitive' } },
        { lastName: { contains: searchTerm, mode: 'insensitive' } },
        { email: { contains: searchTerm, mode: 'insensitive' } },
        // Search by customer name through candidateJobs
        {
          candidateJobs: {
            some: {
              job: {
                customer: {
                  name: { contains: searchTerm, mode: 'insensitive' }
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
                      name: { contains: searchTerm, mode: 'insensitive' }
                    }
                  }
                }
              }
            }
          }
        },
        // Job Type name
        {
          candidateJobs: {
            some: {
              job: {
                jobType: {
                  is: {
                    name: { contains: searchTerm, mode: 'insensitive' }
                  }
                }
              }
            }
          }
        }
      ];

      // Only add status search if the search term matches a valid enum value
      const validStatuses = ['APPLIED', 'TEST_SENT', 'TEST_COMPLETED', 'TEST_PASSED', 'TEST_FAILED', 'HIRED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'REJECTED', 'ON_HOLD', 'CLOSED'];
      if (validStatuses.includes(searchTerm.toUpperCase())) {
        searchConditions.push({
          candidateJobs: {
            some: {
              currentStatus: {
                is: {
                  status: searchTerm.toUpperCase() as any
                }
              }
            }
          }
        } as any);
      }
      whereClause.OR = searchConditions;
    }

    // Build candidateJobs filter based on search term
    let candidateJobsFilter: any = {};
    if (search) {
      const searchTerm = search as string;
      const validStatuses = ['APPLIED', 'TEST_SENT', 'TEST_COMPLETED', 'TEST_PASSED', 'TEST_FAILED', 'HIRED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'REJECTED', 'ON_HOLD', 'CLOSED'];
      if (validStatuses.includes(searchTerm.toUpperCase())) {
        candidateJobsFilter.currentStatus = {
          is: {
            status: searchTerm.toUpperCase() as any
          }
        };
      }
    }

    // Fetch candidates with selected details
    const [candidates, totalCount] = await Promise.all([
      prisma.candidate.findMany({
        where: whereClause,
        include: {
          candidateJobs: {
            where: candidateJobsFilter,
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
                  currentStatus: true
                }
              },
              currentStatus: true,
              // statuses: true,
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
          currentStatus: cj.job.currentStatus
        },
        currentStatus: cj.currentStatus || null,
        // statuses: cj.statuses || [],
        resumes: cj.resumes.map((r: any) => ({
          resumeUrl: r.resumeUrl,
          skill: r.parsedData?.skill || [],
          isActive: r.isActive
        })),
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
                status: status as any
              }
            } : {})
          },
          include: {
            job: {
              include: {
                jobRole: {
                  select: {
                    name: true
                  }
                },
                jobType: {
                  select: {
                    name: true
                  }
                },
                country: {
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
                },
                employmentType: {
                  select: {
                    name: true
                  }
                },
                workingCondition: {
                  select: {
                    name: true
                  }
                },
                jobDetails: {
                  select: {
                    minSalary: true,
                    maxSalary: true,
                    jobDetailQualifications: {
                      select: {
                        qualification: {
                          select: {
                            name: true
                          }
                        }
                      }
                    }
                  }
                },
                jobSkills: {
                  select: {
                    type: true,
                    skill: {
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
            },
            testReports: {
              select: {
                score: true,
                passed: true,
                createdAt: true
              },
              orderBy: {
                createdAt: 'desc'
              }
            },
            resumes: {
              select: {
                uploadedAt: true
              },
              orderBy: {
                uploadedAt: 'desc'
              }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    // Transform data for CSV export - Comprehensive candidate data
    const csvData = candidates
      .filter((candidate: any) => candidate.candidateJobs && candidate.candidateJobs.length > 0) // Only candidates with job applications
      .flatMap((candidate: any) => 
        candidate.candidateJobs.map((candidateJob: any) => {
          try {
          // Get project names
          const projectNames = candidateJob.job.customer?.projects
            ?.map((project: any) => project.name)
            ?.join(', ') || '';

          // Get salary range
          const salaryRange = candidateJob.job.jobDetails 
            ? `${candidateJob.job.jobDetails.minSalary || 'N/A'} - ${candidateJob.job.jobDetails.maxSalary || 'N/A'}`
            : 'N/A';

          // Get qualifications
          const qualifications = candidateJob.job.jobDetails?.jobDetailQualifications
            ?.map((q: any) => q.qualification.name)
            ?.join(', ') || '';

          // Get primary skills
          const primarySkills = candidateJob.job.jobSkills
            ?.filter((js: any) => js.type === 'PRIMARY')
            ?.map((js: any) => js.skill.name)
            ?.join(', ') || '';

          // Get secondary skills
          const secondarySkills = candidateJob.job.jobSkills
            ?.filter((js: any) => js.type === 'SECONDARY')
            ?.map((js: any) => js.skill.name)
            ?.join(', ') || '';

          // Get all skills
          const allSkills = candidateJob.job.jobSkills
            ?.map((js: any) => js.skill.name)
            ?.join(', ') || '';

          // Get latest test report
          const latestTestReport = candidateJob.testReports && candidateJob.testReports.length > 0
            ? candidateJob.testReports[candidateJob.testReports.length - 1] // Get the latest test report
            : null;

          // Get latest test score
          const latestTestScore = latestTestReport?.score || '';

          // Get latest test passed status
          const latestTestPassed = latestTestReport?.passed !== null && latestTestReport?.passed !== undefined
            ? (latestTestReport?.passed ? 'Yes' : 'No') 
            : '';

          // Get latest test date
          const latestTestDate = latestTestReport?.createdAt 
            ? new Date(latestTestReport.createdAt).toLocaleDateString('en-GB') // DD/MM/YYYY format
            : '';

          // Get resume uploaded date (latest resume)
          const resumeUploadedAt = candidateJob.resumes && candidateJob.resumes.length > 0
            ? new Date(candidateJob.resumes[candidateJob.resumes.length - 1]?.uploadedAt).toLocaleDateString('en-GB') // DD/MM/YYYY format
            : '';

          return {
            // Required columns for comprehensive Candidate Reports CSV
            firstName: candidate.firstName || '',
            lastName: candidate.lastName || '',
            fullName: `${candidate.firstName || ''} ${candidate.lastName || ''}`.trim() || 'Unknown Candidate',
            email: candidate.email || '',
            phone: candidate.phone || '',
            applicationStatus: candidateJob.currentStatus?.status || 'APPLIED',
            appliedAt: candidateJob.createdAt ? new Date(candidateJob.createdAt).toLocaleDateString('en-GB') : '', // DD/MM/YYYY format
            testSentAt: candidateJob.testSentAt ? new Date(candidateJob.testSentAt).toLocaleDateString('en-GB') : '', // DD/MM/YYYY format
            testCompletedAt: candidateJob.testCompletedAt ? new Date(candidateJob.testCompletedAt).toLocaleDateString('en-GB') : '', // DD/MM/YYYY format
            jobRole: candidateJob.job.jobRole?.name || '',
            jobType: candidateJob.job.jobType?.name || '',
            country: candidateJob.job.country?.name || '',
            project: projectNames,
            employmentType: candidateJob.job.employmentType?.name || '',
            workingCondition: candidateJob.job.workingCondition?.name || '',
            salaryRange: salaryRange,
            primarySkills: primarySkills,
            secondarySkills: secondarySkills,
            allSkills: allSkills,
            qualifications: qualifications,
            resumeUploadedAt: resumeUploadedAt,
            latestTestScore: latestTestScore,
            latestTestPassed: latestTestPassed,
            latestTestDate: latestTestDate,
            candidateCreatedAt: candidate.createdAt ? new Date(candidate.createdAt).toLocaleDateString('en-GB') : '', // DD/MM/YYYY format
            candidateUpdatedAt: candidate.updatedAt ? new Date(candidate.updatedAt).toLocaleDateString('en-GB') : '' // DD/MM/YYYY format
          };
          } catch (error) {
            // Return a minimal record to prevent CSV export failure
            return {
              firstName: candidate?.firstName || '',
              lastName: candidate?.lastName || '',
              fullName: `${candidate?.firstName || ''} ${candidate?.lastName || ''}`.trim() || 'Unknown Candidate',
              email: candidate?.email || '',
              phone: candidate?.phone || '',
              applicationStatus: 'ERROR',
              appliedAt: '',
              testSentAt: '',
              testCompletedAt: '',
              jobRole: '',
              jobType: '',
              country: '',
              project: '',
              employmentType: '',
              workingCondition: '',
              salaryRange: '',
              primarySkills: '',
              secondarySkills: '',
              allSkills: '',
              qualifications: '',
              resumeUploadedAt: '',
              latestTestScore: '',
              latestTestPassed: '',
              latestTestDate: '',
              candidateCreatedAt: '',
              candidateUpdatedAt: ''
            };
          }
        })
      );

    // Define CSV fields/columns - Comprehensive Candidate Reports
    const fields = [
      { label: 'First Name', value: 'firstName' },
      { label: 'Last Name', value: 'lastName' },
      { label: 'Full Name', value: 'fullName' },
      { label: 'Email', value: 'email' },
      { label: 'Phone', value: 'phone' },
      { label: 'Application Status', value: 'applicationStatus' },
      { label: 'Applied At', value: 'appliedAt' },
      { label: 'Test Sent At', value: 'testSentAt' },
      { label: 'Test Completed At', value: 'testCompletedAt' },
      { label: 'Job Role', value: 'jobRole' },
      { label: 'Job Type', value: 'jobType' },
      { label: 'Country', value: 'country' },
      { label: 'Project', value: 'project' },
      { label: 'Employment Type', value: 'employmentType' },
      { label: 'Working Condition', value: 'workingCondition' },
      { label: 'Salary Range', value: 'salaryRange' },
      { label: 'Primary Skills', value: 'primarySkills' },
      { label: 'Secondary Skills', value: 'secondarySkills' },
      { label: 'All Skills', value: 'allSkills' },
      { label: 'Qualifications', value: 'qualifications' },
      { label: 'Resume Uploaded At', value: 'resumeUploadedAt' },
      { label: 'Latest Test Score', value: 'latestTestScore' },
      { label: 'Latest Test Passed', value: 'latestTestPassed' },
      { label: 'Latest Test Date', value: 'latestTestDate' },
      { label: 'Candidate Created At', value: 'candidateCreatedAt' },
      { label: 'Candidate Updated At', value: 'candidateUpdatedAt' }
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
    errorResponse(res, error, 'CSV export failed');
  }
};

