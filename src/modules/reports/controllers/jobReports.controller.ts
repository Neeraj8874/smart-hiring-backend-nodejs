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
      const searchTerm = search as string;
      const searchConditions = [
        // Search by Job Role
        { jobRole: { name: { contains: searchTerm, mode: 'insensitive' } } },
        // Search by Job Type
        { jobType: { name: { contains: searchTerm, mode: 'insensitive' } } },
        // Search by Customer
        { customer: { name: { contains: searchTerm, mode: 'insensitive' } } },
        // Search by Project (through customer.projects)
        {
          customer: {
            projects: {
              some: {
                name: { contains: searchTerm, mode: 'insensitive' }
              }
            }
          }
        }];

      // Only add status search if the search term matches a valid enum value
      const validStatuses = ['DRAFT', 'OPEN', 'CLOSED', 'REOPEN'];
      if (validStatuses.includes(searchTerm.toUpperCase())) {
        searchConditions.push({ currentStatus: { status: searchTerm.toUpperCase() as any } } as any);
      }

      whereClause.OR = searchConditions;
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
          totalPositions: true,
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
          },
          
          // Count candidates with OFFER_ACCEPTED status
          candidateJobs: {
            where: {
              isActive: true,
              currentStatus: {
                status: 'OFFER_ACCEPTED'
              }
            },
            select: {
              id: true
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
      totalPositions: job.totalPositions || 0, // Number of total positions for this job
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
      totalApplied: job._count.candidateJobs,
      
      // Open positions calculation: totalPositions - candidates with OFFER_ACCEPTED status
      offerAcceptedCount: job.candidateJobs.length,
      openPositions: Math.max(0, (job.totalPositions || 0) - job.candidateJobs.length)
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
      const searchTerm = search as string;
      const searchConditions = [
        // Search by Job Role
        { jobRole: { name: { contains: searchTerm, mode: 'insensitive' } } },
        // Search by Job Type
        { jobType: { name: { contains: searchTerm, mode: 'insensitive' } } },
        // Search by Customer
        { customer: { name: { contains: searchTerm, mode: 'insensitive' } } },
        // Search by Project (through customer.projects)
        {
          customer: {
            projects: {
              some: {
                name: { contains: searchTerm, mode: 'insensitive' }
              }
            }
          }
        }
      ];

      // Only add status search if the search term matches a valid enum value
      const validStatuses = ['DRAFT', 'OPEN', 'CLOSED', 'REOPEN'];
      if (validStatuses.includes(searchTerm.toUpperCase())) {
        searchConditions.push({ currentStatus: { status: searchTerm.toUpperCase() as any } } as any);
      }

      whereClause.OR = searchConditions;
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

    // Transform data for CSV export - Comprehensive Job Reports
    const csvData = jobs.map((job: any) => {
      // Get project names
      const projectNames = job.customer?.projects
        ?.map((project: any) => project.name)
        ?.join(', ') || '';

      // Get qualification names
      const qualificationNames = job.jobDetails?.jobDetailQualifications
        ?.map((q: any) => q.qualification.name)
        ?.join(', ') || '';

      // Get primary skills
      const primarySkills = job.jobSkills
        ?.filter((js: any) => js.type === 'PRIMARY')
        ?.map((js: any) => js.skill.name)
        ?.join(', ') || '';

      // Get secondary skills
      const secondarySkills = job.jobSkills
        ?.filter((js: any) => js.type === 'SECONDARY')
        ?.map((js: any) => js.skill.name)
        ?.join(', ') || '';

      return {
        // Comprehensive columns for Job Reports CSV
        jobId: job.jobId || '',
        jobRole: job.jobRole?.name || '',
        jobType: job.jobType?.name || '',
        country: job.country?.name || '',
        customer: job.customer?.name || '',
        projects: projectNames,
        employmentType: job.employmentType?.name || '',
        currentStatus: job.currentStatus?.status || '',
        openPositions: job.openPositions || 0,
        totalPositions: job.totalPositions || 0,
        totalApplied: job._count.candidateJobs,
        testRequired: job.isTestRequired ? 'Yes' : 'No',
        status: job.isActive ? 'Active' : 'Inactive',
        minSalary: job.jobDetails?.minSalary || '',
        maxSalary: job.jobDetails?.maxSalary || '',
        currency: job.country?.currency || '',
        currencySymbol: job.country?.currencySymbol || '',
        jobSummary: job.jobSummary || '',
        qualifications: qualificationNames,
        primarySkills: primarySkills,
        secondarySkills: secondarySkills,
        createdDate: job.createdAt ? new Date(job.createdAt).toLocaleDateString('en-GB') : '', // DD/MM/YYYY format
        updatedDate: job.updatedAt ? new Date(job.updatedAt).toLocaleDateString('en-GB') : '' // DD/MM/YYYY format
      };
    });

    // Define CSV fields/columns - Comprehensive Job Reports
    const fields = [
      { label: 'Job ID', value: 'jobId' },
      { label: 'Job Role', value: 'jobRole' },
      { label: 'Job Type', value: 'jobType' },
      { label: 'Country', value: 'country' },
      { label: 'Customer', value: 'customer' },
      { label: 'Projects', value: 'projects' },
      { label: 'Employment Type', value: 'employmentType' },
      { label: 'Current Status', value: 'currentStatus' },
      { label: 'Total Positions', value: 'totalPositions' },
      { label: 'Open Positions', value: 'openPositions' },     
      { label: 'Total Applied', value: 'totalApplied' },
      { label: 'Test Required', value: 'testRequired' },
      { label: 'Status', value: 'status' },
      { label: 'Min Salary', value: 'minSalary' },
      { label: 'Max Salary', value: 'maxSalary' },
      { label: 'Currency', value: 'currency' },
      { label: 'Currency Symbol', value: 'currencySymbol' },
      { label: 'Job Summary', value: 'jobSummary' },
      { label: 'Qualifications', value: 'qualifications' },
      { label: 'Primary Skills', value: 'primarySkills' },
      { label: 'Secondary Skills', value: 'secondarySkills' },
      { label: 'Created Date', value: 'createdDate' },
      { label: 'Updated Date', value: 'updatedDate' }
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
    errorResponse(res, error, 'CSV export failed');
  }
};
