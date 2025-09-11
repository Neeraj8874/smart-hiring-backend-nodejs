import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { successResponse, errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { Parser } from 'json2csv';

const prisma = new PrismaClient();

export const getJobReports = async (req: Request, res: Response) => {
  try {
    const {
      search,
      page = 1,
      limit = 10
    } = req.query;

    const pageNum = parseInt(page as string) || 1;
    const limitNum = parseInt(limit as string) || 10;
    const offset = (pageNum - 1) * limitNum;

    // Build where clause with search functionality
    // Search supports: Job Role, Job Type, Customer, Project, Status, Job ID, Job Summary
    const whereClause: any = {
      isActive: true
    };

    if (search) {
      whereClause.OR = [
        // Search by Job Role
        { jobRole: { name: { contains: search as string, mode: 'insensitive' } } },
        // Search by Job Type
        { jobType: { name: { contains: search as string, mode: 'insensitive' } } },
        // Search by Customer
        { customer: { name: { contains: search as string, mode: 'insensitive' } } },
        // Search by Project (through customer.projects)
        {
          customer: {
            projects: {
              some: {
                name: { contains: search as string, mode: 'insensitive' }
              }
            }
          }
        },
        // Search by Status
        // Status search removed - will be added conditionally below
        // Search by Job ID
        { jobId: { contains: search as string, mode: 'insensitive' } },
        // Search by Job Summary
        { jobSummary: { contains: search as string, mode: 'insensitive' } }
      ];

      // Only add status search if the search term matches a valid status
      const validStatuses = ['APPLIED', 'TEST_SENT', 'TEST_COMPLETED', 'TEST_PASSED', 'TEST_FAILED', 'HIRED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'REJECTED', 'ON_HOLD', 'CLOSED'];
      if (validStatuses.includes((search as string).toUpperCase())) {
        whereClause.OR.push({
          currentStatus: { status: { equals: (search as string).toUpperCase() as any } }
        });
      }
    }


    // Fetch jobs with all related data
    const [jobs, totalCount] = await Promise.all([
      prisma.job.findMany({
        where: whereClause,
        select: {
          id: true,
          jobId: true,
          description: true,
          descriptionUrl: true,
          jobSummary: true,
          isTestRequired: true,
          totalPositions: true as any,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          
          // Related entities
          jobRole: {
            select: {
              id: true,
              name: true
            }
          },
          country: {
            select: {
              id: true,
              name: true,
              currency: true,
              currencySymbol: true
            }
          },
          jobType: {
            select: {
              id: true,
              name: true
            }
          },
          customer: {
            select: {
              id: true,
              name: true,
              projects: {
                select: {
                  id: true,
                  name: true
                }
              }
            }
          },
          employmentType: {
            select: {
              id: true,
              name: true
            }
          },
          currentStatus: {
            select: {
              id: true,
              status: true,
              createdAt: true
            }
          },
          
          // Job details
          jobDetails: {
            select: {
              minSalary: true,
              maxSalary: true,
              jobDetailQualifications: {
                select: {
                  qualification: {
                    select: {
                      id: true,
                      name: true
                    }
                  }
                }
              }
            }
          },
          
          // Job skills
          jobSkills: {
            select: {
              type: true,
              skill: {
                select: {
                  id: true,
                  name: true
                }
              },
              skillLevel: {
                select: {
                  id: true,
                  name: true,
                  minExp: true,
                  maxExp: true
                }
              }
            }
          },
          
          // Candidate applications count
          _count: {
            select: {
              candidateJobs: true
            }
          }
        },
        orderBy: [
          { createdAt: 'desc' },
          { jobId: 'asc' }
        ],
        skip: offset,
        take: limitNum
      }),
      prisma.job.count({ where: whereClause })
    ]);

    // Transform the data for better readability
    const results = jobs.map((job:any) => ({
      id: job.id,
      jobId: job.jobId,
      description: job.description,
      descriptionUrl: job.descriptionUrl,
      jobSummary: job.jobSummary,
      isTestRequired: job.isTestRequired,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      
      // Job status (Active/Not Active)
      status: job.isActive ? "Active" : "Not Active",
      
      // Basic info
      jobRole: job.jobRole,
      country: job.country,
      jobType: job.jobType,
      customer: job.customer,
      totalPosition: job.totalPositions || 0, // Number of total positions for this job
      employmentType: job.employmentType,
      currentStatus: job.currentStatus,
      
      // Details
      salary: job.jobDetails ? {
        minSalary: job.jobDetails.minSalary,
        maxSalary: job.jobDetails.maxSalary,
      } : null,
      
      qualifications: job.jobDetails?.jobDetailQualifications.map((q:any) => q.qualification) || [],
      
      // Skills
      skills: job.jobSkills.map((js:any) => ({
        type: js.type,
        skill: js.skill,
        skillLevel: js.skillLevel
      })),
      
      // Statistics
      totalApplied: job._count.candidateJobs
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
    console.error('Error in getJobReports:', error);
    return errorResponse(
      res,
      {},
      error,
      'Failed to fetch job reports',
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
};

// Export Jobs to CSV
export const exportJobCsv = async (req: Request, res: Response) => {
  try {
    const {
      search = '',
      jobRoleId,
      jobTypeId,
      countryId,
      customerId,
      status,
      skillIds,
      employmentTypeId,
      minSalary,
      maxSalary,
      qualificationIds,
      isTestRequired,
      isActive = 'true'
    } = req.query;

    // Build where clause similar to getJobReports for consistency
    const whereClause: any = {
      isActive: isActive === 'true'
    };

    // Apply search filter
    if (search) {
      whereClause.OR = [
        // Search by Job Role
        { jobRole: { name: { contains: search as string, mode: 'insensitive' } } },
        // Search by Job Type
        { jobType: { name: { contains: search as string, mode: 'insensitive' } } },
        // Search by Customer
        { customer: { name: { contains: search as string, mode: 'insensitive' } } },
        // Search by Project (through customer.projects)
        {
          customer: {
            projects: {
              some: {
                name: { contains: search as string, mode: 'insensitive' }
              }
            }
          }
        },
        // Search by Status
        // Status search removed - will be added conditionally below
        // Search by Job ID
        { jobId: { contains: search as string, mode: 'insensitive' } },
        // Search by Job Summary
        { jobSummary: { contains: search as string, mode: 'insensitive' } }
      ];

      // Only add status search if the search term matches a valid status
      const validStatuses = ['APPLIED', 'TEST_SENT', 'TEST_COMPLETED', 'TEST_PASSED', 'TEST_FAILED', 'HIRED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'REJECTED', 'ON_HOLD', 'CLOSED'];
      if (validStatuses.includes((search as string).toUpperCase())) {
        whereClause.OR.push({
          currentStatus: { status: { equals: (search as string).toUpperCase() as any } }
        });
      }
    }

    // Apply other filters
    if (jobRoleId) whereClause.jobRoleId = jobRoleId as string;
    if (jobTypeId) whereClause.jobTypeId = jobTypeId as string;
    if (countryId) whereClause.countryId = countryId as string;
    if (customerId) whereClause.customerId = customerId as string;
    if (employmentTypeId) whereClause.employmentTypeId = employmentTypeId as string;
    if (isTestRequired !== undefined) whereClause.isTestRequired = isTestRequired === 'true';

    if (status) {
      whereClause.currentStatus = {
        status: status as string
      };
    }

    // Skills filter
    if (skillIds) {
      const skillIdArray = (skillIds as string).split(',').map(id => id.trim());
      whereClause.jobSkills = {
        some: {
          isActive: true,
          skillId: { in: skillIdArray }
        }
      };
    }

    // Salary range filter
    if (minSalary || maxSalary) {
      whereClause.jobDetails = {};
      if (minSalary) whereClause.jobDetails.minSalary = { gte: parseInt(minSalary as string) };
      if (maxSalary) whereClause.jobDetails.maxSalary = { lte: parseInt(maxSalary as string) };
    }

    // Qualifications filter
    if (qualificationIds) {
      const qualificationIdArray = (qualificationIds as string).split(',').map(id => id.trim());
      whereClause.jobDetails = {
        ...whereClause.jobDetails,
        jobDetailQualifications: {
          some: {
            isActive: true,
            qualificationId: { in: qualificationIdArray }
          }
        }
      };
    }

    // Fetch jobs with all related data for CSV export
    const jobs = await prisma.job.findMany({
      where: whereClause,
      include: {
        jobRole: {
          select: {
            id: true,
            name: true
          }
        },
        country: {
          select: {
            id: true,
            name: true,
            currency: true,
            currencySymbol: true
          }
        },
        jobType: {
          select: {
            id: true,
            name: true
          }
        },
        customer: {
          select: {
            id: true,
            name: true,
            projects: {
              select: {
                id: true,
                name: true
              }
            }
          }
        },
        employmentType: {
          select: {
            id: true,
            name: true
          }
        },
        currentStatus: {
          select: {
            id: true,
            status: true,
            createdAt: true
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
                    id: true,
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
                id: true,
                name: true
              }
            },
            skillLevel: {
              select: {
                id: true,
                name: true,
                minExp: true,
                maxExp: true
              }
            }
          }
        },
        _count: {
          select: {
            candidateJobs: true
          }
        }
      },
      orderBy: [
        { createdAt: 'desc' },
        { jobId: 'asc' }
      ]
    });

    // Transform data for CSV export - Only include required fields for Job Reports
    const csvData = jobs.map((job:any) => {
      // Get project names
      const projectNames = job.customer?.projects
        ?.map((project:any) => project.name)
        ?.join(', ') || '';

      return {
        // Only include the required columns for Job Reports CSV
        jobRole: job.jobRole?.name || '',
        jobType: job.jobType?.name || '',
        customer: job.customer?.name || '',
        projects: projectNames,
        totalPositions: job.totalPositions || 0,
        totalApplied: job._count.candidateJobs,
        currentStatus: job.currentStatus?.status || ''
      };
    });

    // Define CSV fields/columns - Only include required columns for Job Reports
    const fields = [
      { label: 'Job Role', value: 'jobRole' },
      { label: 'Job Type', value: 'jobType' },
      { label: 'Customer', value: 'customer' },
      { label: 'Project', value: 'projects' },
      { label: 'Total Position', value: 'totalPositions' },
      { label: 'Total Candidate', value: 'totalApplied' },
      { label: 'Status', value: 'currentStatus' }
    ];

    // Generate CSV using json2csv Parser
    const parser = new Parser({ fields });
    const csv = parser.parse(csvData);

    // Generate filename with timestamp
    const timestamp = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
    const filename = `jobs_export_${timestamp}.csv`;

    // Set response headers
    res.header('Content-Type', 'text/csv; charset=utf-8');
    res.header('Content-Disposition', `attachment; filename="${filename}"`);

    // Add BOM for proper Excel encoding
    res.send('\uFEFF' + csv);

  } catch (error) {
    console.error('Error exporting jobs CSV:', error);
    errorResponse(res, error, 'CSV export failed');
  }
};
