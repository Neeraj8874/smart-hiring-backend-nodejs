import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';
import { AUTH_MESSAGES, JOB_MESSAGES } from '../../../constants/messages';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { JobStatusValue } from '@prisma/client';

// Utility function to generate next job ID
const generateNextJobId = async (): Promise<string> => {
  const result = await prisma.$queryRaw<[{ job_id: string }]>`
    SELECT job_id FROM jobs 
    ORDER BY job_id DESC 
    LIMIT 1
  `;

  if (!result || !Array.isArray(result) || result.length < 1) {
    return 'SH0001';
  }

  // Extract the number from the last job ID (e.g., "SH0001" -> 1)
  const lastNumber = parseInt(result[0].job_id.replace('SH', ''), 10);
  const nextNumber = lastNumber + 1;
  
  // Format with leading zeros (e.g., 2 -> "0002")
  return `SH${nextNumber.toString().padStart(4, '0')}`;
};
// import { getPrismaFilterFromPrompt, getSummaryFromResults } from '../../../services/togetherService';
// import { smartSearchJobs } from '../../../services/smartQueryService';


// CREATE
export const createJob = async (req: Request, res: Response) => {
  
  const { 
    jobRoleId, 
    jobTypeId, 
    projectId, 
    countryId, 
    isTestRequired = true,
    description,
    descriptionUrl,
    jobSummary,
    employmentTypeId,
    workingConditionId,
    skills,
    jobDetails
  } = req.body;

  // Validate mandatory fields
  if (!jobRoleId || !jobTypeId || !projectId || !countryId) {
    errorResponse(res, {}, {}, 'Missing Required Fields: jobRoleId, jobTypeId, projectId, countryId are mandatory', HTTP_STATUS.BAD_REQUEST)
    return;
  }

  try {
    const userId = req.user?.id

    if (!userId) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Validate mandatory foreign keys exist
    const [jobRole, jobType, project, country] = await Promise.all([
      prisma.jobRole.findUnique({ where: { id: jobRoleId } }),
      prisma.jobType.findUnique({ where: { id: jobTypeId } }),
      prisma.project.findUnique({ where: { id: projectId } }),
      prisma.country.findUnique({ where: { id: countryId } }),
    ]);

    if (!jobRole) {
      errorResponse(res, {}, {}, 'Invalid jobRoleId', HTTP_STATUS.BAD_REQUEST);
      return;
    }
    if (!jobType) {
      errorResponse(res, {}, {}, 'Invalid jobTypeId', HTTP_STATUS.BAD_REQUEST);
      return;
    } 
    if (!project) {
      errorResponse(res, {}, {}, 'Invalid projectId', HTTP_STATUS.BAD_REQUEST);
      return;
    } 
    if (!country) {
      errorResponse(res, {}, {}, 'Invalid countryId', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Validate optional foreign keys if provided
    if (employmentTypeId) {
      const employmentType = await prisma.employmentType.findUnique({
        where: { id: employmentTypeId }
      });
      if (!employmentType) {
        errorResponse(res, {}, {}, 'Invalid employmentTypeId', HTTP_STATUS.BAD_REQUEST);
        return;
      }
    }

    if (workingConditionId) {
      const workingCondition = await prisma.workingCondition.findUnique({
        where: { id: workingConditionId }
      });
      if (!workingCondition) {
        errorResponse(res, {}, {}, 'Invalid workingConditionId', HTTP_STATUS.BAD_REQUEST);
        return;
      }
    }

    // Validate skills if provided
    if (Array.isArray(skills)) {
      for (const skill of skills) {
        const { skillId, skillLevelId, type } = skill;
    
        if (!skillId || !skillLevelId || !type) {
          errorResponse(res, {}, {}, 'Each skill must have skillId, skillLevelId, and type', HTTP_STATUS.BAD_REQUEST);
          return;
        }
    
        // Validate skillId exists
        const skillExists = await prisma.skill.findUnique({ where: { id: skillId } });
        if (!skillExists) {
          errorResponse(res, {}, {}, `Skill with id ${skillId} does not exist`, HTTP_STATUS.BAD_REQUEST);
          return;
        }
    
        // Validate skillLevelId exists
        const levelExists = await prisma.skillLevel.findUnique({ where: { id: skillLevelId } });
        if (!levelExists) {
          errorResponse(res, {}, {}, `SkillLevel with id ${skillLevelId} does not exist`, HTTP_STATUS.BAD_REQUEST);
          return;
        }
    
        // Validate type is valid SkillType enum
        if (!['PRIMARY', 'SECONDARY'].includes(type)) {
          errorResponse(res, {}, {}, `Invalid skill type: ${type}`, HTTP_STATUS.BAD_REQUEST);
          return;
        }
      }
    }

    // Validate jobDetails if provided
    if (jobDetails) {
      const { minQualificationIds = [] } = jobDetails;
      
      if (Array.isArray(minQualificationIds)) {
        for (const qualificationId of minQualificationIds) {
          const qualification = await prisma.qualification.findUnique({
            where: { id: qualificationId }
          });
          if (!qualification) {
            errorResponse(res, {}, {}, `Qualification with id ${qualificationId} does not exist`, HTTP_STATUS.BAD_REQUEST);
            return;
          }
        }
      }
    }

    // Step 1: Generate next job ID
    const nextJobId = await generateNextJobId();

    // Step 2: Create the job with all provided data
    const jobData: any = {
      jobId: nextJobId,
      jobRoleId,
      jobTypeId,
      projectId,
      countryId,
      isTestRequired: typeof isTestRequired === 'boolean' ? isTestRequired : true,
      isActive: true,
    };

    // Add optional fields if provided
    if (description !== undefined) jobData.description = description;
    if (descriptionUrl !== undefined) jobData.descriptionUrl = descriptionUrl;
    if (jobSummary !== undefined) jobData.jobSummary = jobSummary;
    if (employmentTypeId !== undefined) jobData.employmentTypeId = employmentTypeId;
    if (workingConditionId !== undefined) jobData.workingConditionId = workingConditionId;

    const job = await prisma.job.create({
      data: jobData,
    });

    // Step 2: Create JobStatus entry with "Draft"
    const jobStatus = await prisma.jobStatus.create({
      data: {
        status: JobStatusValue.DRAFT,
        jobId: job.id,
        createdById: userId,
        updatedById: userId,
      },
    });

    // Step 3: Update job with currentStatusId
    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: {
        currentStatusId: jobStatus.id,
      },
    });

    // Step 4: Create jobSkills if provided
    if (Array.isArray(skills) && skills.length > 0) {
      const skillsData = skills.map((skill: any) => ({
        jobId: job.id,
        skillId: skill.skillId,
        skillLevelId: skill.skillLevelId,
        type: skill.type,
      }));
      
      await prisma.jobSkill.createMany({ data: skillsData });
    }

    // Step 5: Create jobDetails if provided
    if (jobDetails) {
      const { minSalary, maxSalary, workingConditionNote, minQualificationIds = [] } = jobDetails;
      
      const jobDetailData: any = {
        jobId: job.id,
        isActive: true,
      };

      if (minSalary !== undefined) jobDetailData.minSalary = minSalary;
      if (maxSalary !== undefined) jobDetailData.maxSalary = maxSalary;
      if (workingConditionNote !== undefined) jobDetailData.workingConditionNote = workingConditionNote;

      const jobDetail = await prisma.jobDetail.create({
        data: jobDetailData,
      });

      // Create qualifications mapping if provided
      if (minQualificationIds.length > 0) {
        const qualificationsData = minQualificationIds.map((qualificationId: string) => ({
          jobDetailId: jobDetail.id,
          qualificationId,
        }));
        
        await prisma.jobDetailQualification.createMany({ data: qualificationsData });
      }
    }

    // Step 6: Fetch complete job with all relations
    const completeJob = await prisma.job.findUnique({
      where: { id: job.id },
      include: {
        jobRole: true,
        country: true,
        jobType: true,
        project: true,
        employmentType: true,
        workingCondition: true,
        currentStatus: true,
        jobSkills: {
          include: { 
            skill: true, 
            skillLevel: true 
          }
        },
        jobDetails: {
          include: {
            jobDetailQualifications: {
              include: {
                qualification: true
              }
            }
          }
        }
      },
    });

    successResponse(res, completeJob, {}, JOB_MESSAGES.JOB_CREATED, HTTP_STATUS.CREATED);
  } catch (error) {
    console.error(error)
    errorResponse(res, {}, error, 'Failed to create job', HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Fetch All Jobs
export const getAllJobs = async (req: Request, res: Response) => {
  try {
    const {
      page = '1',
      limit = '10',
      search = '',
      sortBy = 'createdAt',
      order = 'desc',
      jobRoleId,
      jobTypeId,
      projectId,
      countryId,
      skillId,
      skillLevelId,
      skillType,
      qualificationId,
      minSalary,
      maxSalary,
      status, // JobStatusValue: DRAFT | OPEN | CLOSED
    } = req.query;

    const pageNumber = parseInt(page as string, 10);
    const pageSize = parseInt(limit as string, 10);
    const skip = (pageNumber - 1) * pageSize;

    // Base where clause
    const whereClause: any = {
      isActive: true,
      deletedAt: null,
    };

    // Optional filters
    if (jobRoleId) whereClause.jobRoleId = jobRoleId;
    if (jobTypeId) whereClause.jobTypeId = jobTypeId;
    if (projectId) whereClause.projectId = projectId;
    if (countryId) whereClause.countryId = countryId;
    if (skillId || skillLevelId || skillType) {
      whereClause.jobSkills = {
        some: {
          ...(skillId ? { skillId: skillId as string } : {}),
          ...(skillLevelId ? { skillLevelId: skillLevelId as string } : {}),
          ...(skillType ? { type: skillType as string } : {}),
          isActive: true,
        },
      };
    }


    // Salary filters
    if (minSalary || maxSalary || qualificationId) {
      whereClause.jobDetail = {};
    }

    if (minSalary) {
      whereClause.jobDetail.minSalary = {
        gte: parseInt(minSalary as string),
      };
    }

    if (maxSalary) {
      whereClause.jobDetail.maxSalary = {
        lte: parseInt(maxSalary as string),
      };
    }

    if (qualificationId) {
      whereClause.jobDetail.jobDetailQualifications = {
        some: {
          qualificationId: qualificationId as string,
        },
      };
    }


    // Search logic
    if (search) {
      whereClause.OR = [
        { description: { contains: search as string, mode: 'insensitive' } },
        { jobSummary: { contains: search as string, mode: 'insensitive' } },
        {
          jobRole: {
            name: { contains: search as string, mode: 'insensitive' },
          },
        },
        {
          jobType: {
            name: { contains: search as string, mode: 'insensitive' },
          },
        },
        {
          country: {
            name: { contains: search as string, mode: 'insensitive' },
          },
        },
        {
          project: {
            name: { contains: search as string, mode: 'insensitive' },
          },
        },
        {
          jobSkills: {
            some: {
              skill: {
                name: { contains: search as string, mode: 'insensitive' },
              },
            },
          },
        },
        {
          jobDetails: {
            jobDetailQualifications: {
              some: {
                qualification: {
                  name: { contains: search as string, mode: 'insensitive' },
                },
              },
            },
          },
        },
      ];
    }

    // If status is provided, filter by currentStatus.status
    const includeClause: any = {
      jobRole: true,
      jobType: true,
      country: true,
      project: true,
      workingCondition: true,
      employmentType: true,
      currentStatus: true,
      jobDetails: {
        include: {
          jobDetailQualifications: {
            include: {
              qualification: true,
            },
          },
        },
      },
      jobSkills: {
        where: { isActive: true },
        include: {
          skill: true,
          skillLevel: true, // assuming "level" is the field for SkillLevel relation
        },
      },
    };

    const [jobs, total] = await Promise.all([
      prisma.job.findMany({
        skip,
        take: pageSize,
        where: {
          ...whereClause,
          ...(status
            ? {
                currentStatus: {
                  status: status as JobStatusValue,
                },
              }
            : {}),
        },
        orderBy: {
          [sortBy as string]: order === 'asc' ? 'asc' : 'desc',
        },
        include: includeClause,
      }),

      prisma.job.count({
        where: {
          ...whereClause,
          ...(status
            ? {
                currentStatus: {
                  status: status as JobStatusValue,
                },
              }
            : {}),
        },
      }),
    ]);

    successResponse(
      res,
      {
        page: pageNumber,
        limit: pageSize,
        totalPages: Math.ceil(total / pageSize),
        totalItems: total,
        jobs,
      },
      {},
      'Jobs fetched successfully',
      200
    );
    return;
  } catch (error) {
    console.error('Error fetching jobs:', error);
     errorResponse(res, {}, error, 'Failed to fetch jobs', 500);
     return
  }
};

// FETCH ALL JOBS WITH ADVANCE FILTER
interface GetJobsRequest {
    // Pagination
    page?: number;
    limit?: number;
    
    // Search
    search?: string | string[];
    
    // Multi-select filters
    jobRoleIds?: string[];
    jobTypeIds?: string[];
    projectIds?: string[];
    countryIds?: string[];
    skillIds?: string[];
    skillLevelIds?: string[];
    qualificationIds?: string[];
    employmentTypeIds?: string[];
    workingConditionIds?: string[];
    statuses?: ('DRAFT' | 'OPEN' | 'CLOSED')[]; // JobStatusValue enum
    
    // Range filters
    minSalary?: number;
    maxSalary?: number;
    minSkillExp?: number;
    maxSkillExp?: number;
    
    // Boolean filters
    isActive?: boolean;
    isTestRequired?: boolean;
    hasJobDetails?: boolean;
    hasSkills?: boolean;
    hasQualifications?: boolean;
    
    // Date range filters
    createdAfter?: string; // ISO date string
    createdBefore?: string;
    updatedAfter?: string;
    updatedBefore?: string;
    
    // Skill type filter
    skillTypes?: ('PRIMARY' | 'SECONDARY')[];
    
    // Sorting
    sortBy?: string;
    order?: 'asc' | 'desc';
    
    // Additional options
    includeInactive?: boolean;
    fields?: string[]; // Select specific fields to return
  }
  
  export const fetchAllJobs = async (req: Request, res: Response) => {
    try {
      // Extract parameters from query string (GET) or body (POST)
      const params = req.method === 'GET' ? req.query : req.body;
      
      // Default values with proper typing and parsing
      const {
        page = 1,
        limit = 10,
        search,
        jobRoleIds = [],
        jobTypeIds = [],
        projectIds = [],
        countryIds = [],
        skillIds = [],
        skillLevelIds = [],
        qualificationIds = [],
        employmentTypeIds = [],
        workingConditionIds = [],
        statuses = [],
        minSalary,
        maxSalary,
        minSkillExp,
        maxSkillExp,
        isActive = true,
        isTestRequired,
        hasJobDetails,
        hasSkills,
        hasQualifications,
        createdAfter,
        createdBefore,
        updatedAfter,
        updatedBefore,
        skillTypes = [],
        sortBy = 'createdAt',
        order = 'desc',
        includeInactive = false,
        fields = [],
      }: GetJobsRequest = params;
  
      // Enhanced validation
      const pageNumber = Math.max(1, Number(page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
      
      if (pageNumber < 1) {
         errorResponse(res, new Error('Page must be greater than 0'), 'Invalid pagination');
         return
      }
      
      if (pageSize > 100) {
         errorResponse(res, new Error('Limit cannot exceed 100'), 'Invalid limit');
         return
      }
  
      const skip = (pageNumber - 1) * pageSize;
  
      // Base where clause - Fixed isActive logic
      const whereClause: any = {
        deletedAt: null,
      };
  
      // Fix isActive filter logic
      if (!includeInactive) {
        whereClause.isActive = isActive;
      }
  
      // 🔍 Enhanced Search with multiple terms
      if (search) {
        const searchTerms = Array.isArray(search) 
          ? search.filter(term => term && typeof term === 'string' && term.trim().length > 0)
          : typeof search === 'string' && search.trim() ? [search.trim()] : [];
  
        if (searchTerms.length > 0) {
          whereClause.OR = searchTerms.map(searchTerm => ({
            OR: [
              { description: { contains: searchTerm, mode: 'insensitive' } },
              { jobSummary: { contains: searchTerm, mode: 'insensitive' } },
              { descriptionUrl: { contains: searchTerm, mode: 'insensitive' } },
              // Job role
              {
                jobRole: {
                  name: { contains: searchTerm, mode: 'insensitive' },
                },
              },
              // Job type
              {
                jobType: {
                  name: { contains: searchTerm, mode: 'insensitive' },
                },
              },
              // Country
              {
                country: {
                  name: { contains: searchTerm, mode: 'insensitive' },
                },
              },
              // Project
              {
                project: {
                  name: { contains: searchTerm, mode: 'insensitive' },
                },
              },
              // Employment type
              {
                employmentType: {
                  name: { contains: searchTerm, mode: 'insensitive' },
                },
              },
              // Working condition
              {
                workingCondition: {
                  name: { contains: searchTerm, mode: 'insensitive' },
                },
              },
              // Skills
              {
                jobSkills: {
                  some: {
                    isActive: true,
                    skill: {
                      name: { contains: searchTerm, mode: 'insensitive' },
                    },
                  },
                },
              },
              // Qualifications through jobDetails
              {
                jobDetails: {
                  jobDetailQualifications: {
                    some: {
                      isActive: true,
                      qualification: {
                        name: { contains: searchTerm, mode: 'insensitive' },
                      },
                    },
                  },
                },
              },
              // Current status - Fixed enum handling
              ...(Object.values(['DRAFT', 'OPEN', 'CLOSED']).includes(searchTerm.toUpperCase()) ? [{
                currentStatus: {
                  status: searchTerm.toUpperCase() as 'DRAFT' | 'OPEN' | 'CLOSED',
                },
              }] : []),
            ],
          }));
        }
      }
  
      // 🎯 Multi-select filters with proper array handling
      const arrayFilters = [
        { field: 'jobRoleId', values: jobRoleIds },
        { field: 'jobTypeId', values: jobTypeIds },
        { field: 'projectId', values: projectIds },
        { field: 'countryId', values: countryIds },
        { field: 'employmentTypeId', values: employmentTypeIds },
        { field: 'workingConditionId', values: workingConditionIds },
      ];
  
      arrayFilters.forEach(({ field, values }) => {
        const validValues = Array.isArray(values) ? values.filter(v => v && typeof v === 'string') : [];
        if (validValues.length > 0) {
          whereClause[field] = { in: validValues };
        }
      });
  
      // Status filter (using currentStatus relation) - Fixed
      const validStatuses = Array.isArray(statuses) 
        ? statuses.filter(s => ['DRAFT', 'OPEN', 'CLOSED'].includes(s)) 
        : [];
      
      if (validStatuses.length > 0) {
        whereClause.currentStatus = {
          status: { in: validStatuses },
        };
      }
  
      // Boolean filters
      if (typeof isTestRequired === 'boolean') {
        whereClause.isTestRequired = isTestRequired;
      }
  
      // Date range filters with proper error handling
      try {
        if (createdAfter || createdBefore) {
          whereClause.createdAt = {};
          if (createdAfter) {
            const date = new Date(createdAfter);
            if (isNaN(date.getTime())) {
              throw new Error('Invalid createdAfter date format');
            }
            whereClause.createdAt.gte = date;
          }
          if (createdBefore) {
            const date = new Date(createdBefore);
            if (isNaN(date.getTime())) {
              throw new Error('Invalid createdBefore date format');
            }
            whereClause.createdAt.lte = date;
          }
        }
  
        if (updatedAfter || updatedBefore) {
          whereClause.updatedAt = {};
          if (updatedAfter) {
            const date = new Date(updatedAfter);
            if (isNaN(date.getTime())) {
              throw new Error('Invalid updatedAfter date format');
            }
            whereClause.updatedAt.gte = date;
          }
          if (updatedBefore) {
            const date = new Date(updatedBefore);
            if (isNaN(date.getTime())) {
              throw new Error('Invalid updatedBefore date format');
            }
            whereClause.updatedAt.lte = date;
          }
        }
      } catch (dateError) {
         errorResponse(res, dateError, 'Invalid date format in filters');
         return
      }
  
      // Skills filter with support for multiple criteria - Fixed
      const validSkillIds = Array.isArray(skillIds) ? skillIds.filter(v => v && typeof v === 'string') : [];
      const validSkillLevelIds = Array.isArray(skillLevelIds) ? skillLevelIds.filter(v => v && typeof v === 'string') : [];
      const validSkillTypes = Array.isArray(skillTypes) ? skillTypes.filter(t => ['PRIMARY', 'SECONDARY'].includes(t)) : [];
      const hasSkillFilters = validSkillIds.length > 0 || validSkillLevelIds.length > 0 || 
                             validSkillTypes.length > 0 || minSkillExp !== undefined || maxSkillExp !== undefined;
  
      if (hasSkillFilters) {
        const skillFilter: any = {
          some: {
            isActive: true,
          },
        };
  
        if (validSkillIds.length > 0) {
          skillFilter.some.skillId = { in: validSkillIds };
        }
  
        if (validSkillLevelIds.length > 0) {
          skillFilter.some.skillLevelId = { in: validSkillLevelIds };
        }
  
        if (validSkillTypes.length > 0) {
          skillFilter.some.type = { in: validSkillTypes };
        }
  
        // Skill experience range filter - Fixed to use proper relation
        if (minSkillExp !== undefined || maxSkillExp !== undefined) {
          const skillLevelFilter: any = {};
          
          if (minSkillExp !== undefined) {
            const minExp = Number(minSkillExp);
            if (!isNaN(minExp)) {
              skillLevelFilter.minExp = { gte: minExp };
            }
          }
          
          if (maxSkillExp !== undefined) {
            const maxExp = Number(maxSkillExp);
            if (!isNaN(maxExp)) {
              skillLevelFilter.maxExp = { lte: maxExp };
            }
          }
          
          if (Object.keys(skillLevelFilter).length > 0) {
            skillFilter.some.skillLevel = skillLevelFilter;
          }
        }
  
        whereClause.jobSkills = skillFilter;
      }
  
      // Job details related filters - Fixed logic
      const validQualificationIds = Array.isArray(qualificationIds) ? qualificationIds.filter(v => v && typeof v === 'string') : [];
      const hasSalaryFilter = minSalary !== undefined || maxSalary !== undefined;
      const hasQualificationFilter = validQualificationIds.length > 0;
      const needsJobDetailsFilter = hasSalaryFilter || hasQualificationFilter || hasJobDetails !== undefined || hasQualifications !== undefined;
  
      if (needsJobDetailsFilter) {
        if (hasJobDetails === false) {
          whereClause.jobDetails = null;
        } else {
          whereClause.jobDetails = {
            isActive: true,
          };
  
          // Salary range filter - Fixed numeric validation
          if (hasSalaryFilter) {
            if (minSalary !== undefined) {
              const min = Number(minSalary);
              if (!isNaN(min)) {
                whereClause.jobDetails.minSalary = { gte: min };
              }
            }
            
            if (maxSalary !== undefined) {
              const max = Number(maxSalary);
              if (!isNaN(max)) {
                whereClause.jobDetails.maxSalary = { lte: max };
              }
            }
          }
  
          // Qualifications filter
          if (hasQualificationFilter) {
            whereClause.jobDetails.jobDetailQualifications = {
              some: {
                isActive: true,
                qualificationId: { in: validQualificationIds },
              },
            };
          }
  
          if (typeof hasQualifications === 'boolean') {
            if (hasQualifications) {
              whereClause.jobDetails.jobDetailQualifications = {
                ...whereClause.jobDetails.jobDetailQualifications,
                some: {
                  isActive: true,
                  ...whereClause.jobDetails.jobDetailQualifications?.some,
                },
              };
            } else {
              whereClause.jobDetails.jobDetailQualifications = { none: {} };
            }
          }
        }
      }
  
      // Skills existence filter
      if (typeof hasSkills === 'boolean') {
        if (hasSkills) {
          whereClause.jobSkills = {
            ...whereClause.jobSkills,
            some: {
              isActive: true,
              ...whereClause.jobSkills?.some,
            },
          };
        } else {
          whereClause.jobSkills = { none: {} };
        }
      }
  
      // ✅ Enhanced sorting validation
      const validSortFields = [
        'createdAt', 'updatedAt', 'description', 'jobSummary',
        'jobRole', 'jobType', 'country', 'project', 'employmentType',
        'workingCondition', 'minSalary', 'maxSalary', 'status'
      ];
  
      const safeSortBy = validSortFields.includes(sortBy) ? sortBy : 'createdAt';
      const safeOrder = order === 'asc' ? 'asc' : 'desc';
  
      let orderBy: any = {};
      switch (safeSortBy) {
        case 'createdAt':
        case 'updatedAt':
        case 'description':
        case 'jobSummary':
          orderBy = { [safeSortBy]: safeOrder };
          break;
        case 'jobRole':
          orderBy = { jobRole: { name: safeOrder } };
          break;
        case 'jobType':
          orderBy = { jobType: { name: safeOrder } };
          break;
        case 'country':
          orderBy = { country: { name: safeOrder } };
          break;
        case 'project':
          orderBy = { project: { name: safeOrder } };
          break;
        case 'employmentType':
          orderBy = { employmentType: { name: safeOrder } };
          break;
        case 'workingCondition':
          orderBy = { workingCondition: { name: safeOrder } };
          break;
        case 'minSalary':
        case 'maxSalary':
          orderBy = { jobDetails: { [safeSortBy]: safeOrder } };
          break;
        case 'status':
          orderBy = { currentStatus: { status: safeOrder } };
          break;
        default:
          orderBy = { createdAt: 'desc' };
      }
  
      // 🔁 Enhanced Query with proper includes - Fixed optional relations
      const includeClause: any = {
        jobRole: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
        jobType: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
        country: {
          select: {
            id: true,
            name: true,
            currency: true,
            currencySymbol: true,
            isActive: true,
          },
        },
        project: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
        employmentType: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
        workingCondition: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
        currentStatus: {
          select: {
            id: true,
            status: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
            createdBy: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
            updatedBy: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        jobDetails: {
          select: {
            id: true,
            minSalary: true,
            maxSalary: true,
            workingConditionNote: true,
            isActive: true,
            jobDetailQualifications: {
              where: { isActive: true },
              select: {
                id: true,
                qualification: {
                  select: {
                    id: true,
                    name: true,
                    isActive: true,
                  },
                },
              },
            },
          },
        },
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
              },
            },
            skillLevel: {
              select: {
                id: true,
                name: true,
                minExp: true,
                maxExp: true,
                isActive: true,
              },
            },
          },
          orderBy: { type: 'asc' },
        },
        // Include job status history if needed
        jobStatuses: {
          where: { isActive: true },
          select: {
            id: true,
            status: true,
            createdAt: true,
            createdBy: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 5, // Limit to last 5 status changes
        },
        // Include candidate jobs count - Fixed to ensure proper field selection
        candidateJobs: {
          where: { 
            isActive: true,
            deletedAt: null 
          },
          select: {
            id: true,
            status: true,
          },
        },
      };

      const filteredJobIds = (
        await prisma.job.findMany({
          where: whereClause,
          select: { id: true },
        })
      ).map((j) => j.id);
  
      const [jobs, total, jobRoles, countries, projects] = await Promise.all([
        prisma.job.findMany({
          skip,
          take: pageSize,
          where: whereClause,
          orderBy,
          include: {
          ...includeClause,
          candidateJobs: {
            include: {
            _count: {
              select: { resumes: true },
            },
            },
          },
    },
        }),
        prisma.job.count({ where: whereClause }),
        prisma.jobRole.findMany({
          where: {
            jobs: { some: { id: { in: filteredJobIds } } },
          },
          distinct: ["id"],
          select: { id: true, name: true },
        }),

        prisma.country.findMany({
          where: {
            jobs: { some: { id: { in: filteredJobIds } } },
          },
          distinct: ["id"],
          select: { id: true, name: true },
        }),

        prisma.project.findMany({
          where: {
            jobs: { some: { id: { in: filteredJobIds } } },
          },
          distinct: ["id"],
          select: { id: true, name: true },
        }),
      ]);
      const jobsWithResumeCount = jobs.map(({ candidateJobs, ...jobs }) => ({
        ...jobs,
        resumeCount: candidateJobs.length,
      }));
      // 📊 Enhanced job mapping with computed fields and null safety
      const enhancedJobs = jobsWithResumeCount
    //   const enhancedJobs = jobs.map(job => {
    //     // Calculate candidate statistics with null safety and explicit typing
    //     const candidateStats = job.candidateJobs?.reduce((acc, candidateJob) => {
    //       acc.total++;
    //       // Explicitly check that this is a candidateJob with status property
    //       if ('status' in candidateJob && typeof candidateJob.status === 'string') {
    //         const status = candidateJob.status;
    //         acc[status] = (acc[status] || 0) + 1;
    //       }
    //       return acc;
    //     }, { total: 0 } as Record<string, number> & { total: number }) || { total: 0 };
  
    //     return {
    //       id: job.id,
    //       description: job.description,
    //       descriptionUrl: job.descriptionUrl,
    //       jobSummary: job.jobSummary,
    //       isActive: job.isActive,
    //       isTestRequired: job.isTestRequired,
    //       createdAt: job.createdAt,
    //       updatedAt: job.updatedAt,
          
    //       // Related entities
    //       jobRole: job.jobRole,
    //       jobType: job.jobType,
    //       country: job.country,
    //       project: job.project,
    //       employmentType: job.employmentType || null,
    //       workingCondition: job.workingCondition || null,
          
    //       // Current status
    //       currentStatus: job.currentStatus || null,
          
    //       // Skills with enhanced data and null safety
    //       skills: (job.jobSkills?? []).map(js => ({
    //         id: js.skill.id,
    //         name: js.skill.name,
    //         isActive: js.skill.isActive,
    //         type: js.type, // PRIMARY or SECONDARY
    //         level: js.skillLevel ? {
    //           id: js.skillLevel.id,
    //           name: js.skillLevel.name,
    //           minExp: js.skillLevel.minExp,
    //           maxExp: js.skillLevel.maxExp,
    //           isActive: js.skillLevel.isActive,
    //           experienceRange: js.skillLevel.minExp !== null && js.skillLevel.maxExp !== null
    //             ? `${js.skillLevel.minExp}-${js.skillLevel.maxExp} years`
    //             : null,
    //         } : null,
    //       })) || [],
          
    //       // Job details with enhanced formatting and null safety
    //       jobDetails: job.jobDetails ? {
    //         id: job.jobDetails.id,
    //         minSalary: job.jobDetails.minSalary,
    //         maxSalary: job.jobDetails.maxSalary,
    //         workingConditionNote: job.jobDetails.workingConditionNote,
    //         isActive: job.jobDetails.isActive,
            
    //         // Formatted salary range
    //         salaryRange: job.jobDetails.minSalary && job.jobDetails.maxSalary ? {
    //           min: job.jobDetails.minSalary,
    //           max: job.jobDetails.maxSalary,
    //           currency: job.country?.currency || null,
    //           currencySymbol: job.country?.currencySymbol || '',
    //           formatted: `${job.country?.currencySymbol || ''}${job.jobDetails.minSalary} - ${job.country?.currencySymbol || ''}${job.jobDetails.maxSalary}`,
    //         } : null,
            
    //         // Qualifications
    //         qualifications: job.jobDetails?.jobDetailQualifications?.map(jdq => ({
    //           id: jdq.qualification.id,
    //           name: jdq.qualification.name,
    //           isActive: jdq.qualification.isActive,
    //         })) || [],
    //       } : null,
          
    //       // Status history
    //       statusHistory: job.jobStatuses || [],
          
    //       // Computed statistics
    //       statistics: {
    //         totalCandidates: candidateStats.total,
    //         candidatesByStatus: candidateStats,
    //         skillsCount: {
    //           total: job.jobSkills?.length || 0,
    //           primary: job.jobSkills?.filter(js => js.type === 'PRIMARY').length || 0,
    //           secondary: job.jobSkills?.filter(js => js.type === 'SECONDARY').length || 0,
    //         },
    //         qualificationsCount: job.jobDetails?.jobDetailQualifications?.length || 0,
    //         hasJobDetails: !!job.jobDetails,
    //         hasSkills: (job.jobSkills?.length || 0) > 0,
    //         hasQualifications: (job.jobDetails?.jobDetailQualifications?.length || 0) > 0,
    //       },
          
    //       // Computed fields
    //       daysSinceCreated: Math.floor((Date.now() - new Date(job.createdAt).getTime()) / (1000 * 60 * 60 * 24)),
    //       daysSinceUpdated: Math.floor((Date.now() - new Date(job.updatedAt).getTime()) / (1000 * 60 * 60 * 24)),
    //     };
    //   });
  
      // 📈 Response with detailed metadata
       successResponse(
        res,
        {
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
            jobRoleIds: validArrayFilter(jobRoleIds),
            jobTypeIds: validArrayFilter(jobTypeIds),
            projectIds: validArrayFilter(projectIds),
            countryIds: validArrayFilter(countryIds),
            skillIds: validSkillIds,
            skillLevelIds: validSkillLevelIds,
            qualificationIds: validQualificationIds,
            employmentTypeIds: validArrayFilter(employmentTypeIds),
            workingConditionIds: validArrayFilter(workingConditionIds),
            statuses: validStatuses,
            skillTypes: validSkillTypes,
            salaryRange: {
              min: minSalary ? Number(minSalary) : null,
              max: maxSalary ? Number(maxSalary) : null,
            },
            skillExperienceRange: {
              min: minSkillExp ? Number(minSkillExp) : null,
              max: maxSkillExp ? Number(maxSkillExp) : null,
            },
            dateRanges: {
              created: {
                after: createdAfter || null,
                before: createdBefore || null,
              },
              updated: {
                after: updatedAfter || null,
                before: updatedBefore || null,
              },
            },
            booleanFilters: {
              isActive,
              isTestRequired,
              hasJobDetails,
              hasSkills,
              hasQualifications,
              includeInactive,
            },
          },
          
          sorting: {
            sortBy: safeSortBy,
            order: safeOrder,
          },
          
          summary: {
            totalJobs: total,
            activeJobs: enhancedJobs.filter(job => job.isActive).length,
            jobsWithTests: enhancedJobs.filter(job => job.isTestRequired).length,
            // jobsWithDetails: enhancedJobs.filter(job => job.statistics.hasJobDetails).length,
            // averageCandidatesPerJob: total > 0 ? Math.round((enhancedJobs.reduce((sum, job) => sum + job.statistics.totalCandidates, 0) / total) * 100) / 100 : 0,
          },
          
          jobs: enhancedJobs,
          filters: {
            jobRoles,
            countries,
            projects
          }
        },
        {},
        'Jobs fetched successfully',
        200
      );
      return
    } catch (error) {
      console.error('Error fetching jobs:', error);
       errorResponse(res, error, 'Failed to fetch jobs');
       return
    }
  };
  
  // Helper function to validate array filters
  function validArrayFilter(arr: any): string[] {
    return Array.isArray(arr) ? arr.filter(v => v && typeof v === 'string') : [];
  }

// FETCH JOB BY ID
export const getJobById = async (req: Request, res: Response) => {
  try {
    const jobId = req.params.id;

    // Basic validation
    if (!jobId || typeof jobId !== 'string') {
      errorResponse(res, {}, {}, 'Invalid Job ID provided', HTTP_STATUS.BAD_REQUEST);
      return
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        jobRole: true,
        country: true,
        jobType: true,
        project: true,
        employmentType: true,
        workingCondition: true,
        currentStatus: true,
        jobSkills: {
          include: { skill: true, skillLevel: true}
        },
        jobDetails: {
          include: {
            jobDetailQualifications: {
              include: {
                qualification: true
              }
            }
          }
        }
      }
    });

    if (!job) {
       errorResponse(res, {}, {}, 'Job not found', HTTP_STATUS.NOT_FOUND);
       return
    }

     successResponse(res, job, {}, "Fetched!", HTTP_STATUS.OK);
     return
  } catch (error) {
    console.error("Error in getJobById:", error);
     errorResponse(res, {}, error, 'Something Went Wrong!', HTTP_STATUS.INTERNAL_SERVER_ERROR);
     return
  }
};

// UPDATE JOB
export const updateJob = async (req: Request, res: Response) => {
  const jobId = req.params.id;
  const {
    jobRoleId, 
    jobTypeId, 
    projectId, 
    countryId, 
    isTestRequired,
    skills,
    description,
    descriptionUrl,
    jobSummary,
    employmentTypeId,
    workingConditionId,
    jobDetails
  } = req.body;

  if (!jobId) {
     errorResponse(res, {}, {}, 'Job ID is required', 400);
     return
  }

  try {
    const job = await prisma.job.findUnique({ where: { id: jobId } });
    if (!job) {
       errorResponse(res, {}, {}, JOB_MESSAGES.JOB_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
       return
    }

      // Validate JobRole ID
      if (jobRoleId) {
        const jobRoleExists = await prisma.jobRole.findUnique({
          where: { id: jobRoleId }
        });
        if (!jobRoleExists) {
          errorResponse(res, {}, {}, 'Invalid jobRoleId', HTTP_STATUS.BAD_REQUEST);
          return;
        }
      }

      // Validate JobType ID
      if (jobTypeId) {
        const jobTypeExists = await prisma.jobType.findUnique({
          where: { id: jobTypeId }
        });
        if (!jobTypeExists) {
          errorResponse(res, {}, {}, 'Invalid jobTypeId', HTTP_STATUS.BAD_REQUEST);
          return;
        } 
      }

      // Validate Country ID
      if (countryId) {
        const countryExists = await prisma.country.findUnique({
          where: { id: countryId }
        });
        if (!countryExists) {
          errorResponse(res, {}, {}, 'Invalid countryId', HTTP_STATUS.BAD_REQUEST);
          return;
        }
      }

      // Validate Project ID
      if (projectId) {
        const projectExists = await prisma.project.findUnique({
          where: { id: projectId }
        });
        if (!projectExists) {
          errorResponse(res, {}, {}, 'Invalid projectId', HTTP_STATUS.BAD_REQUEST);
          return;
        }
      }

    // Validate Employment Type ID
    if (employmentTypeId) {
      const employmentTypeExists = await prisma.employmentType.findUnique({
        where: { id: employmentTypeId },
      });
      if (!employmentTypeExists) {
         errorResponse(res, {}, {}, 'Invalid employmentTypeId', HTTP_STATUS.BAD_REQUEST);
         return
      }
    }

    // Validate Working Condition ID
    if (workingConditionId) {
      const workingConditionExists = await prisma.workingCondition.findUnique({
        where: { id: workingConditionId },
      });
      if (!workingConditionExists) {
         errorResponse(res, {}, {}, 'Invalid workingConditionId', HTTP_STATUS.BAD_REQUEST);
         return
      }
    }

    // Update Job Details
    if (jobDetails) {
      const {
        minSalary,
        maxSalary,
        workingConditionNote,
        minQualificationIds = [],
      } = jobDetails;
    
      // Check if JobDetail exists
      const existingDetail = await prisma.jobDetail.findUnique({
        where: { jobId },
        select: { id: true },
      });
    
      if (existingDetail) {
        // Delete existing qualifications mapping
        if (minQualificationIds.length > 0) {
          await prisma.jobDetailQualification.deleteMany({
            where: { jobDetailId: existingDetail.id },
          });
        }
    
        // Create new qualifications mapping
        const qualificationsData = minQualificationIds.map((qualificationId: string) => ({
          qualificationId,
        }));
    
        // Update JobDetail
        await prisma.jobDetail.update({
          where: { id : existingDetail?.id },
          data: {
            minSalary,
            maxSalary,
            workingConditionNote,
            jobDetailQualifications: {
              createMany: { data: qualificationsData },
            },
          },
        });
      } else {
        // Create new JobDetail with qualifications
        await prisma.jobDetail.create({
          data: {
            jobId,
            minSalary,
            maxSalary,
            workingConditionNote,
            jobDetailQualifications: {
              createMany: {
                data: minQualificationIds.map((qualificationId: string) => ({
                  qualificationId,
                })),
              },
            },
          },
        });
      }
    }

    // Prepare dynamic update payload
    const updateData: any = {};
    if (description !== undefined) updateData.description = description;
    if (descriptionUrl !== undefined) updateData.descriptionUrl = descriptionUrl;
    if (jobSummary !== undefined) updateData.jobSummary = jobSummary;
    if (employmentTypeId !== undefined) updateData.employmentTypeId = employmentTypeId;
    if (workingConditionId !== undefined) updateData.workingConditionId = workingConditionId;
    if (jobRoleId !== undefined) updateData.jobRoleId = jobRoleId;
    if (jobTypeId !== undefined) updateData.jobTypeId = jobTypeId;
    if (countryId !== undefined) updateData.countryId = countryId;
    if (projectId !== undefined) updateData.projectId = projectId;
    if (isTestRequired !== undefined) updateData.isTestRequired = isTestRequired;

    // Update jobSkills if skills are provided
    if (Array.isArray(skills)) {
      // Validate each skill object has skillId, levelId, and type
      for (const skill of skills) {
        const { skillId, skillLevelId, type } = skill;
    
        if (!skillId || !skillLevelId || !type) {
          throw new Error('Each skill must have skillId, skillLevelId, and type');
        }
    
        // Validate skillId exists
        const skillExists = await prisma.skill.findUnique({ where: { id: skillId } });
        if (!skillExists) {
          throw new Error(`Skill with id ${skillId} does not exist`);
        }
    
        // Validate skillLevelId exists
        const levelExists = await prisma.skillLevel.findUnique({ where: { id: skillLevelId } });
        if (!levelExists) {
          throw new Error(`SkillLevel with id ${skillLevelId} does not exist`);
        }
    
        // Optional: validate type is valid SkillType enum
        if (!['PRIMARY', 'SECONDARY'].includes(type)) {
          throw new Error(`Invalid skill type: ${type}`);
        }
      }
    
      // Remove existing jobSkill entries for this job
      await prisma.jobSkill.deleteMany({ where: { jobId } });
    
      // Create new entries
      const skillsData = skills.map((skill: any) => ({
        jobId,
        skillId: skill.skillId,
        skillLevelId: skill.skillLevelId,
        type: skill.type,
      }));
    
      await prisma.jobSkill.createMany({ data: skillsData });
    }
    // Update job
    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: updateData,
      include: {
        jobSkills: true,
        jobDetails: true,
        jobRole: true,
        jobType: true,
        country: true,
        project: true,
        currentStatus: true,
      },
    });

     successResponse(res, updatedJob, {}, 'Job updated successfully', HTTP_STATUS.OK);
     return
  } catch (error) {
    console.error(error);
     errorResponse(res, {}, error, 'Failed to update job', HTTP_STATUS.INTERNAL_SERVER_ERROR);
     return
  }
};

export const getAnalytics = async (req: Request, res: Response) => {
  try {
    const includesParam = (req.query.include as string) || '';
    // Support aliases (case-insensitive), dedupe, and normalize to canonical sections
    const includeAliasMap: Record<string, 'summary' | 'jobsDistribution' | 'roleDistribution' | 'typeDistribution' | 'jobTrend' | 'candidateDistribution' | 'topSkillsInDemand'> = {
      summary: 'summary',
      jobsdistribution: 'jobsDistribution',
      projectjobs: 'jobsDistribution',
      roleDistribution: 'roleDistribution',
      roledistribution: 'roleDistribution',
      typeDistribution: 'typeDistribution',
      typedistribution: 'typeDistribution',
      jobtrend: 'jobTrend',
      jobTrend: 'jobTrend',
      candidatDistribution: 'candidateDistribution',
      candidatedistribution: 'candidateDistribution',
      byjobtype: 'candidateDistribution',
      byjobrole: 'candidateDistribution',
      topskillsindemand: 'topSkillsInDemand',
      topSkillsInDemand: 'topSkillsInDemand',
      skillsindemand: 'topSkillsInDemand',
      skillsInDemand: 'topSkillsInDemand',
    } as any;

    const includes = Array.from(
      new Set(
        includesParam
          .split(',')
          .map(s => s.trim())
          .filter(Boolean)
          .map(key => includeAliasMap[(key || '').replace(/\s+/g, '').toLowerCase()] || key)
      )
    );

    // Project filtering parameters
    const projectId = req.query.projectId as string;
    const projectName = req.query.projectName as string;

    const responseData: any = {
      summary: {},
      jobsDistribution: {},
      candidateDistribution: {},
      topSkillsInDemand: {},
    };

    // ---------------- SUMMARY ---------------- //
    if (includes.length === 0 || includes.includes('summary')) {
      const [totalJobs, activeJobs, draftJobs, closedJobs, totalCandidates, totalProjects, totalJobRoles, totalJobTypes, totalCountries, jobsWithoutCandidates] =
        await Promise.all([
          prisma.job.count(),
          prisma.job.count({ where: { currentStatus: { status: 'OPEN' } } }),
          prisma.job.count({ where: { currentStatus: { status: 'DRAFT' } } }),
          prisma.job.count({ where: { currentStatus: { status: 'CLOSED' } } }),
          prisma.candidate.count(),
          prisma.project.count({ where: { isActive: true } }),
          prisma.jobRole.count({ where: { isActive: true } }),
          prisma.jobType.count({ where: { isActive: true } }),
          prisma.country.count({ where: { isActive: true } }),
          prisma.job.count({
      where: {
              candidateJobs: { none: { isActive: true } }
            }
          })
        ]);

      responseData.summary = {
        totalJobs,
        activeJobs,
        draftJobs,
        closedJobs,
        totalCandidates,
        jobsWithoutCandidates,
        totalProjects,
        totalJobRole: totalJobRoles,
        totalJobType: totalJobTypes,
        totalCountries,
      };
    }

    // ---------------- JOBS DISTRIBUTION ---------------- //
    if (includes.length === 0 || includes.includes('jobsDistribution')) {
      // Build project filter
      const projectFilter: any = { isActive: true };
      if (projectId) {
        projectFilter.id = projectId;
      }
      if (projectName) {
        projectFilter.name = { contains: projectName, mode: 'insensitive' };
      }

      const projectsWithJobs = await prisma.project.findMany({
        where: projectFilter,
      select: {
        id: true,
        name: true,
        jobs: {
          select: {
            id: true,
            jobRole: { select: { id: true, name: true } },
            jobType: { select: { id: true, name: true } },
            currentStatus: { select: { status: true } },
              candidateJobs: { where: { isActive: true }, select: { id: true } },
              descriptionUrl: true,
              isTestRequired: true,
              createdAt: true,
              jobDetails: { select: { minSalary: true, maxSalary: true } },
              country: { select: { currency: true, currencySymbol: true } },
          }
        }
      }
    });

      responseData.jobsDistribution.projectJobs = projectsWithJobs.map(p => {
        const totalJobs = p.jobs.length;
        const activeJobs = p.jobs.filter(j => j.currentStatus?.status === 'OPEN').length;
        const draftJobs = p.jobs.filter(j => j.currentStatus?.status === 'DRAFT').length;
        const closedJobs = p.jobs.filter(j => j.currentStatus?.status === 'CLOSED').length;
        const totalCandidates = p.jobs.reduce((sum, j) => sum + j.candidateJobs.length, 0);

        const minSalaries = p.jobs.map(j => j.jobDetails?.minSalary).filter((v): v is number => typeof v === 'number');
        const maxSalaries = p.jobs.map(j => j.jobDetails?.maxSalary).filter((v): v is number => typeof v === 'number');

        return {
      projectId: p.id,
      projectName: p.name,
          totalJobs,
          jobsByStatus: {
            draft: draftJobs,
            open: activeJobs,
            closed: closedJobs,
          },
          totalCandidates,
          avgSalaryRange: {
            min: minSalaries.length ? Math.round(minSalaries.reduce((s, n) => s + n, 0) / minSalaries.length) : null,
            max: maxSalaries.length ? Math.round(maxSalaries.reduce((s, n) => s + n, 0) / maxSalaries.length) : null,
            currency: p.jobs[0]?.country?.currency || null,
            currencySymbol: p.jobs[0]?.country?.currencySymbol || null,
          },
      jobs: p.jobs.map(j => ({
        jobId: j.id,
        jobRole: j.jobRole?.name || null,
        jobType: j.jobType?.name || null,
        status: j.currentStatus?.status || null,
            candidateCount: j.candidateJobs.length,
            hasJD: Boolean(j.descriptionUrl),
            hasTestRequired: Boolean(j.isTestRequired),
            daysOpen: j.currentStatus?.status === 'OPEN'
              ? Math.floor((Date.now() - j.createdAt.getTime()) / (1000 * 60 * 60 * 24))
              : null,
            salaryRange: {
              min: j.jobDetails?.minSalary || null,
              max: j.jobDetails?.maxSalary || null,
              currency: j.country?.currency || null,
            }
          }))
        };
      }).sort((a, b) => b.totalJobs - a.totalJobs);
    }

    // ---------------- ROLE DISTRIBUTION ---------------- //
    if (includes.length === 0 || includes.includes('roleDistribution')) {
      // Build job filter for role distribution
      const jobFilterForRole: any = {};
      if (projectId) {
        jobFilterForRole.projectId = projectId;
      }
      if (projectName) {
        jobFilterForRole.project = {
          name: { contains: projectName, mode: 'insensitive' }
        };
      }
      const statusParamForRole = req.query.jobStatus as string | undefined;
      if (statusParamForRole) {
        jobFilterForRole.currentStatus = { status: statusParamForRole as JobStatusValue };
      }

    const groupedByRole = await prisma.job.groupBy({
      by: ['jobRoleId'],
        where: jobFilterForRole,
        _count: { _all: true },
    });

    const roles = await prisma.jobRole.findMany({
        where: { id: { in: groupedByRole.map(g => g.jobRoleId).filter(Boolean) as string[] } },
      select: { id: true, name: true }
    });

    const roleIdToName = new Map(roles.map(r => [r.id, r.name]));

      responseData.jobsDistribution.roleDistribution = (await Promise.all(
        groupedByRole.map(async g => {
          const baseWhere: any = { jobRoleId: g.jobRoleId, ...(projectId ? { projectId } : {}), ...(projectName ? { project: { name: { contains: projectName, mode: 'insensitive' } } } : {}) };
          const draft = await prisma.job.count({ where: { ...baseWhere, currentStatus: { status: JobStatusValue.DRAFT } } });
          const open = await prisma.job.count({ where: { ...baseWhere, currentStatus: { status: JobStatusValue.OPEN } } });
          const closed = await prisma.job.count({ where: { ...baseWhere, currentStatus: { status: JobStatusValue.CLOSED } } });

          if (statusParamForRole) {
            const desired = (statusParamForRole as JobStatusValue);
            return {
              jobRoleId: g.jobRoleId,
              jobRoleName: roleIdToName.get(g.jobRoleId) || 'Unknown',
              jobCount: g._count._all,
              statusBreakdown: {
                draft: desired === JobStatusValue.DRAFT ? draft : 0,
                open: desired === JobStatusValue.OPEN ? open : 0,
                closed: desired === JobStatusValue.CLOSED ? closed : 0,
              }
            };
          }

          return {
            jobRoleId: g.jobRoleId,
            jobRoleName: roleIdToName.get(g.jobRoleId) || 'Unknown',
            jobCount: g._count._all,
            statusBreakdown: { draft, open, closed }
          };
        })
      )).sort((a, b) => b.jobCount - a.jobCount);
    }

    // ---------------- TYPE DISTRIBUTION ---------------- //
    if (includes.length === 0 || includes.includes('typeDistribution')) {
      // Build job filter for type distribution
      const jobFilterForType: any = {};
      if (projectId) {
        jobFilterForType.projectId = projectId;
      }
      if (projectName) {
        jobFilterForType.project = {
          name: { contains: projectName, mode: 'insensitive' }
        };
      }
      const statusParamForType = req.query.jobStatus as string | undefined;
      if (statusParamForType) {
        jobFilterForType.currentStatus = { status: statusParamForType as JobStatusValue };
      }

      const groupedByType = await prisma.job.groupBy({
        by: ['jobTypeId'],
        where: jobFilterForType,
        _count: { _all: true },
      });

      const types = await prisma.jobType.findMany({
        where: { id: { in: groupedByType.map(g => g.jobTypeId).filter(Boolean) as string[] } },
        select: { id: true, name: true }
      });

      const typeIdToName = new Map(types.map(t => [t.id, t.name]));

      responseData.jobsDistribution.typeDistribution = (await Promise.all(
        groupedByType.map(async g => {
          const baseWhere: any = { jobTypeId: g.jobTypeId, ...(projectId ? { projectId } : {}), ...(projectName ? { project: { name: { contains: projectName, mode: 'insensitive' } } } : {}) };
          const draft = await prisma.job.count({ where: { ...baseWhere, currentStatus: { status: JobStatusValue.DRAFT } } });
          const open = await prisma.job.count({ where: { ...baseWhere, currentStatus: { status: JobStatusValue.OPEN } } });
          const closed = await prisma.job.count({ where: { ...baseWhere, currentStatus: { status: JobStatusValue.CLOSED } } });

          if (statusParamForType) {
            const desired = (statusParamForType as JobStatusValue);
            return {
              jobTypeId: g.jobTypeId,
              jobTypeName: typeIdToName.get(g.jobTypeId) || 'Unknown',
              jobCount: g._count._all,
              statusBreakdown: {
                draft: desired === JobStatusValue.DRAFT ? draft : 0,
                open: desired === JobStatusValue.OPEN ? open : 0,
                closed: desired === JobStatusValue.CLOSED ? closed : 0,
              }
            };
          }

          return {
            jobTypeId: g.jobTypeId,
            jobTypeName: typeIdToName.get(g.jobTypeId) || 'Unknown',
            jobCount: g._count._all,
            statusBreakdown: { draft, open, closed }
          };
        })
      )).sort((a, b) => b.jobCount - a.jobCount);
    }

    // ---------------- JOB TREND ---------------- //
    if (includes.length === 0 || includes.includes('jobTrend')) {
      const granularityRaw = (req.query.granularity as string) || 'daily';
      const jobStatus = (req.query.jobStatus as string) || undefined;

      let granularity: 'daily' | 'weekly' | 'monthly' =
        ['daily', 'weekly', 'monthly'].includes(granularityRaw)
          ? (granularityRaw as any)
          : 'daily';

      const now = new Date();
      let startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
      let endDate = req.query.endDate ? new Date(req.query.endDate as string) : now;

      // Support relative ranges; also auto-set granularity based on which relative filter is used
      const daysParam = req.query.days as string | undefined;
      const weeksParam = req.query.weeks as string | undefined;
      const monthsParam = req.query.months as string | undefined;

      if (daysParam) {
        granularity = 'daily';
      } else if (weeksParam) {
        granularity = 'weekly';
      } else if (monthsParam) {
        granularity = 'monthly';
      }

      if (!startDate) {
        // Priority: days > weeks > months
        if (daysParam) {
          const d = Number(daysParam);
          if (!isNaN(d) && d > 0) {
            const s = new Date(endDate);
            s.setDate(s.getDate() - (d - 1));
            startDate = s;
          }
        } else if (weeksParam) {
          const w = Number(weeksParam);
          if (!isNaN(w) && w > 0) {
            const s = new Date(endDate);
            s.setDate(s.getDate() - (w * 7 - 1));
            startDate = s;
          }
        } else if (monthsParam) {
          const m = Number(monthsParam);
          if (!isNaN(m) && m > 0) {
            const s = new Date(endDate);
            s.setMonth(s.getMonth() - m);
            s.setDate(s.getDate() + 1); // inclusive
            startDate = s;
          }
        }

        // Fallback default window by granularity when no relative provided
        if (!startDate) {
          const defaultStart = new Date(endDate);
          if (granularity === 'daily') defaultStart.setDate(defaultStart.getDate() - 29);
          else if (granularity === 'weekly') defaultStart.setDate(defaultStart.getDate() - 7 * 11);
          else defaultStart.setMonth(defaultStart.getMonth() - 11);
          startDate = defaultStart;
        }
      }

      // Build job filter for trend
      const jobFilterForTrend: any = {
        createdAt: { gte: startDate, lte: endDate },
        ...(jobStatus ? { currentStatus: { status: jobStatus as JobStatusValue } } : {})
      };
      
      if (projectId) {
        jobFilterForTrend.projectId = projectId;
      }
      if (projectName) {
        jobFilterForTrend.project = {
          name: { contains: projectName, mode: 'insensitive' }
        };
      }

   const trendJobs = await prisma.job.findMany({
        where: jobFilterForTrend,
     select: {
       id: true,
       createdAt: true,
          jobRole: { select: { name: true } },
          project: { select: { name: true } },
          currentStatus: { select: { status: true } }
     },
     orderBy: { createdAt: 'asc' },
   });

      responseData.jobsDistribution.jobTrend = {
        granularity,
        range: { startDate, endDate },
        details: trendJobs.map(j => ({
     jobId: j.id,
     createdAt: j.createdAt,
     jobRole: j.jobRole?.name || null,
     project: j.project?.name || null,
          jobStatus: j.currentStatus?.status || null
        })),
      };
    }

    // ---------------- CANDIDATE DISTRIBUTION ---------------- //
    if (includes.length === 0 || includes.includes('candidateDistribution')) {
      // Build job filter for candidate distribution
      const jobFilterForCandidate: any = {};
      if (projectId) {
        jobFilterForCandidate.projectId = projectId;
      }
      if (projectName) {
        jobFilterForCandidate.project = {
          name: { contains: projectName, mode: 'insensitive' }
        };
      }

      const jobTypes = await prisma.jobType.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          jobs: {
            where: jobFilterForCandidate,
            select: {
              candidateJobs: { where: { isActive: true }, select: { id: true } }
            }
          }
        }
      });

      const jobRoles = await prisma.jobRole.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          jobs: {
            where: jobFilterForCandidate,
            select: {
              candidateJobs: { where: { isActive: true }, select: { id: true } }
            }
          }
        }
      });

      responseData.candidateDistribution = {
        byJobType: jobTypes.map(t => ({
          jobTypeId: t.id,
          jobTypeName: t.name,
          candidateCount: t.jobs.reduce((sum, j) => sum + j.candidateJobs.length, 0),
        })).sort((a, b) => b.candidateCount - a.candidateCount),
        byJobRole: jobRoles.map(r => ({
          jobRoleId: r.id,
          jobRoleName: r.name,
          candidateCount: r.jobs.reduce((sum, j) => sum + j.candidateJobs.length, 0),
        })).sort((a, b) => b.candidateCount - a.candidateCount)
      };
    }

    // ---------------- TOP SKILLS IN DEMAND ---------------- //
    if (includes.length === 0 || includes.includes('topSkillsInDemand')) {
      // Build job filter for skills analysis
      const jobFilterForSkills: any = { isActive: true };
      if (projectId) {
        jobFilterForSkills.projectId = projectId;
      }
      if (projectName) {
        jobFilterForSkills.project = {
          name: { contains: projectName, mode: 'insensitive' }
        };
      }

      // Get skills with their usage count across all jobs
      const skillsWithCount = await prisma.skill.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          jobs: {
            where: {
              isActive: true,
              job: jobFilterForSkills
            },
            select: {
              id: true,
              type: true,
              skillLevel: {
                select: {
                  id: true,
                  name: true,
                  minExp: true,
                  maxExp: true
                }
              }
            }
          }
        }
      });

             // Process and sort skills by demand (usage count)
       const topSkillsData = skillsWithCount
         .map(skill => ({
           skillId: skill.id,
           skillName: skill.name,
           totalUsage: skill.jobs.length,
           primaryUsage: skill.jobs.filter(js => js.type === 'PRIMARY').length,
           secondaryUsage: skill.jobs.filter(js => js.type === 'SECONDARY').length,
           skillLevels: skill.jobs.reduce((levels, jobSkill) => {
             const levelName = jobSkill.skillLevel.name;
             levels[levelName] = (levels[levelName] || 0) + 1;
             return levels;
           }, {} as Record<string, number>),
           averageExperienceRange: {
             min: skill.jobs.length > 0 
               ? Math.min(...skill.jobs.map(js => js.skillLevel.minExp || 0).filter(exp => exp > 0))
               : 0,
             max: skill.jobs.length > 0 
               ? Math.max(...skill.jobs.map(js => js.skillLevel.maxExp || 0).filter(exp => exp > 0))
               : 0
           }
         }))
         .filter(skill => skill.totalUsage > 0) // Only include skills that are actually used
         .sort((a, b) => b.totalUsage - a.totalUsage) // Sort by total usage (demand)
         .slice(0, 5); // Limit to top 5 skills only

      responseData.topSkillsInDemand = {
        totalSkills: topSkillsData.length,
        skills: topSkillsData,
        summary: {
          mostDemandedSkill: topSkillsData[0] || null,
          averageUsagePerSkill: topSkillsData.length > 0 
            ? Math.round(topSkillsData.reduce((sum, skill) => sum + skill.totalUsage, 0) / topSkillsData.length)
            : 0,
          skillsWithHighDemand: topSkillsData.filter(skill => skill.totalUsage >= 5).length, // Skills used in 5+ jobs
          primarySkillsCount: topSkillsData.filter(skill => skill.primaryUsage > 0).length,
          secondarySkillsCount: topSkillsData.filter(skill => skill.secondaryUsage > 0).length
        }
      };
    }

     successResponse(
      res,
      responseData,
      {},
      'Enhanced analytics fetched successfully',
      200
    );
    return

  } catch (error) {
    console.error('Error fetching analytics:', error);
     errorResponse(res, {}, error, 'Failed to fetch analytics', 500);
     return
  }
};

// Enhanced API: Create Job and Generate JD
export const createJobWithJD = async (req: Request, res: Response) => {
  try {
    const { 
      jobRoleId, 
      jobTypeId, 
      projectId, 
      countryId, 
      isTestRequired = true,
      description,
      descriptionUrl,
      jobSummary,
      employmentTypeId,
      workingConditionId,
      skills,
      jobDetails,
      generateJD = true, // New parameter to control JD generation
      jdTemplate = 'basic' // Template type for JD generation
    } = req.body;

    // Validate mandatory fields
    if (!jobRoleId || !jobTypeId || !projectId || !countryId) {
      errorResponse(res, {}, {}, 'Missing Required Fields: jobRoleId, jobTypeId, projectId, countryId are mandatory', HTTP_STATUS.BAD_REQUEST)
      return;
    }

    const userId = req.user?.id

    if (!userId) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Validate mandatory foreign keys exist
    const [jobRole, jobType, project, country] = await Promise.all([
      prisma.jobRole.findUnique({ where: { id: jobRoleId } }),
      prisma.jobType.findUnique({ where: { id: jobTypeId } }),
      prisma.project.findUnique({ where: { id: projectId } }),
      prisma.country.findUnique({ where: { id: countryId } }),
    ]);

    if (!jobRole) {
      errorResponse(res, {}, {}, 'Invalid jobRoleId', HTTP_STATUS.BAD_REQUEST);
      return;
    }
    if (!jobType) {
      errorResponse(res, {}, {}, 'Invalid jobTypeId', HTTP_STATUS.BAD_REQUEST);
      return;
    } 
    if (!project) {
      errorResponse(res, {}, {}, 'Invalid projectId', HTTP_STATUS.BAD_REQUEST);
      return;
    } 
    if (!country) {
      errorResponse(res, {}, {}, 'Invalid countryId', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Validate optional foreign keys if provided
    if (employmentTypeId) {
      const employmentType = await prisma.employmentType.findUnique({
        where: { id: employmentTypeId }
      });
      if (!employmentType) {
        errorResponse(res, {}, {}, 'Invalid employmentTypeId', HTTP_STATUS.BAD_REQUEST);
        return;
      }
    }

    if (workingConditionId) {
      const workingCondition = await prisma.workingCondition.findUnique({
        where: { id: workingConditionId }
      });
      if (!workingCondition) {
        errorResponse(res, {}, {}, 'Invalid workingConditionId', HTTP_STATUS.BAD_REQUEST);
        return;
      }
    }

    // Validate skills if provided
    if (Array.isArray(skills)) {
      for (const skill of skills) {
        const { skillId, skillLevelId, type } = skill;
    
        if (!skillId || !skillLevelId || !type) {
          errorResponse(res, {}, {}, 'Each skill must have skillId, skillLevelId, and type', HTTP_STATUS.BAD_REQUEST);
          return;
        }
    
        // Validate skillId exists
        const skillExists = await prisma.skill.findUnique({ where: { id: skillId } });
        if (!skillExists) {
          errorResponse(res, {}, {}, `Skill with id ${skillId} does not exist`, HTTP_STATUS.BAD_REQUEST);
          return;
        }
    
        // Validate skillLevelId exists
        const levelExists = await prisma.skillLevel.findUnique({ where: { id: skillLevelId } });
        if (!levelExists) {
          errorResponse(res, {}, {}, `SkillLevel with id ${skillLevelId} does not exist`, HTTP_STATUS.BAD_REQUEST);
          return;
        }
    
        // Validate type is valid SkillType enum
        if (!['PRIMARY', 'SECONDARY'].includes(type)) {
          errorResponse(res, {}, {}, `Invalid skill type: ${type}`, HTTP_STATUS.BAD_REQUEST);
          return;
        }
      }
    }

    // Validate jobDetails if provided
    if (jobDetails) {
      const { minQualificationIds = [] } = jobDetails;
      
      if (Array.isArray(minQualificationIds)) {
        for (const qualificationId of minQualificationIds) {
          const qualification = await prisma.qualification.findUnique({
            where: { id: qualificationId }
          });
          if (!qualification) {
            errorResponse(res, {}, {}, `Qualification with id ${qualificationId} does not exist`, HTTP_STATUS.BAD_REQUEST);
            return;
          }
        }
      }
    }

    // Step 1: Generate next job ID
    const nextJobId = await generateNextJobId();

    // Step 2: Create the job with all provided data
    const jobData: any = {
      jobId: nextJobId,
      jobRoleId,
      jobTypeId,
      projectId,
      countryId,
      isTestRequired: typeof isTestRequired === 'boolean' ? isTestRequired : true,
      isActive: true,
    };

    // Add optional fields if provided
    if (description !== undefined) jobData.description = description;
    if (descriptionUrl !== undefined) jobData.descriptionUrl = descriptionUrl;
    if (jobSummary !== undefined) jobData.jobSummary = jobSummary;
    if (employmentTypeId !== undefined) jobData.employmentTypeId = employmentTypeId;
    if (workingConditionId !== undefined) jobData.workingConditionId = workingConditionId;

    const job = await prisma.job.create({
      data: jobData,
    });

    // Step 3: Create JobStatus entry with "DRAFT"
    const jobStatus = await prisma.jobStatus.create({
      data: {
        status: JobStatusValue.DRAFT,
        jobId: job.id,
        createdById: userId,
        updatedById: userId,
        isActive: true,
      },
    });

    // Step 4: Update job with currentStatusId
    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: {
        currentStatusId: jobStatus.id,
      },
    });

    // Step 5: Create jobSkills if provided
    if (Array.isArray(skills) && skills.length > 0) {
      const skillsData = skills.map((skill: any) => ({
        jobId: job.id,
        skillId: skill.skillId,
        skillLevelId: skill.skillLevelId,
        type: skill.type,
      }));
      
      await prisma.jobSkill.createMany({ data: skillsData });
    }

    // Step 6: Create jobDetails if provided
    if (jobDetails) {
      const { minSalary, maxSalary, workingConditionNote, minQualificationIds = [] } = jobDetails;
      
      const jobDetailData: any = {
        jobId: job.id,
        isActive: true,
      };

      if (minSalary !== undefined) jobDetailData.minSalary = minSalary;
      if (maxSalary !== undefined) jobDetailData.maxSalary = maxSalary;
      if (workingConditionNote !== undefined) jobDetailData.workingConditionNote = workingConditionNote;

      const jobDetail = await prisma.jobDetail.create({
        data: jobDetailData,
      });

      // Create qualifications mapping if provided
      if (minQualificationIds.length > 0) {
        const qualificationsData = minQualificationIds.map((qualificationId: string) => ({
          jobDetailId: jobDetail.id,
          qualificationId,
        }));
        
        await prisma.jobDetailQualification.createMany({ data: qualificationsData });
      }
    }

    // Step 7: Generate JD if requested
    let jdUrl = null;
    if (generateJD) {
      try {
        // Import required services dynamically to avoid circular dependencies
        const { generatePdfFromTemplate } = await import('../../../services/pdfGeneratorService');
        const { uploadToS3 } = await import('../../../services/S3UploadService');
        const path = await import('path');

        // Generate the PDF from HTML template
        const htmlTemplatePath = path.join(__dirname, '../../../templates/JD-template-basic.html');
        const pdfBuffer = await generatePdfFromTemplate(htmlTemplatePath, job.id);

        // Upload the PDF to S3
        const year = new Date().getFullYear();
        const fileName = `Vrize-JD-${jobRole.name.replace(/\s+/g, '-')}-${nextJobId}.pdf`;
        const { url } = await uploadToS3({
          buffer: pdfBuffer,
          keyPrefix: `job-descriptions/${year}/${job.id}/`,
          fileName,
        });

        jdUrl = url;

        // Update job with JD URL
        await prisma.job.update({
          where: { id: job.id },
          data: {
            descriptionUrl: url,
          },
        });

        // Create new JobStatus record for OPEN status
        const openStatus = await prisma.jobStatus.create({
          data: {
            status: JobStatusValue.OPEN,
            isActive: true,
            jobId: job.id,
            createdById: userId,
            updatedById: userId,
          },
        });

        // Update job with OPEN status
        if (openStatus) {
          await prisma.job.update({
            where: { id: job.id },
            data: {
              currentStatusId: openStatus.id,
            },
          });
        }

      } catch (jdError) {
        console.error('JD generation error:', jdError);
        // Continue with job creation even if JD generation fails
        // The job will remain in DRAFT status
      }
    }

    // Step 8: Fetch complete job with all relations
    const completeJob = await prisma.job.findUnique({
      where: { id: job.id },
      include: {
        jobRole: true,
        country: true,
        jobType: true,
        project: true,
        employmentType: true,
        workingCondition: true,
        currentStatus: true,
        jobSkills: {
          include: { 
            skill: true, 
            skillLevel: true 
          }
        },
        jobDetails: {
          include: {
            jobDetailQualifications: {
              include: {
                qualification: true
              }
            }
          }
        }
      },
    });

    successResponse(res, {
      job: completeJob,
      jdGenerated: generateJD,
      jdUrl: jdUrl,
      message: generateJD && jdUrl ? 'Job created and JD generated successfully' : 'Job created successfully (JD generation skipped)'
    }, {}, 'Job created successfully', HTTP_STATUS.CREATED);

  } catch (error) {
    console.error(error)
    errorResponse(res, {}, error, 'Failed to create job', HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// export const archiveJob = async (req: Request, res: Response): Promise<void> => {
//   const jobId = req.params.jobId;

//   try {
//     const job = await prisma.job.findUnique({ where: { id: jobId } });

//     if (!job) {
//       errorResponse(res, {}, {}, 'Job not found', 404);
//       return;
//     }

//     const newIsActive = !job.isActive;

//     const updatedJob = await prisma.$transaction(async (tx) => {
//       const updatedJob = await tx.job.update({
//         where: { id: jobId },
//         data: { isActive: newIsActive },
//       });

//       const candidates = await tx.candidate.updateMany({
//         where: { jobId },
//         data: { isActive: newIsActive },
//       });

      
//       const candidateIds = await tx.candidate.findMany({
//         where: { jobId },
//         select: { id: true }
//       });

//       const candidateIdList = candidateIds.map(c => c.id);

//       const tests = await tx.test.updateMany({
//         where: { candidateId: { in: candidateIdList } },
//         data: { isActive: newIsActive },
//       });

//       const testIds = await tx.test.findMany({
//         where: { candidateId: { in: candidateIdList } },
//         select: { id: true }
//       });

//       const testIdList = testIds.map(t => t.id);

//       const reminders = await tx.reminder.updateMany({
//         where: { testId: { in: testIdList } },
//         data: { isActive: newIsActive },
//       });

//       return updatedJob;
//     });

//     successResponse(res, updatedJob, {}, `Job ${newIsActive ? 'activated' : 'deactivated'} successfully`, 200);
//   } catch (error) {
//     console.error('Error updating job isActive:', error);
//     errorResponse(res, {}, error, 'Failed to toggle job active status', 500);
//   }
// };

// DELETE
// export const deleteJob = async (req: Request, res: Response) => {
//   try {
//     await prisma.job.delete({ where: { id: parseInt(req.params.id) } });
//     successResponse(res, {}, {}, 'Job deleted', 200);
//   } catch (error) {
//     errorResponse(res, {}, error, 'Failed to delete job', 500);
//   }
// };

// Uplaod Job Description
// export const uploadJobDescriptions = async (req: Request, res: Response) => {
//   try {
//     const jobId = req.params.jobId;
//     const files = req.files as Express.Multer.File[];

//     if (!files || files.length === 0) {
//       errorResponse(res, {}, {}, 'No JD files uploaded', 400);
//       return
//     }

//     // Ensure job exists
//     const job = await prisma.job.findUnique({ where: { id: jobId } });
//     if (!job) {
//       errorResponse(res, {}, {}, 'Job not found', 404);
//       return
//     }

//     const relativePaths = files.map(file => {
//       const relativePath = path.join('uploads', 'JobDescriptions', jobId, file.filename);
//       return relativePath.replace(/\\/g, '/'); // ensure forward slashes

//     });

//     // Append to existing descriptionUrl list
//     await prisma.job.update({
//       where: { id: jobId },
//       data: {
//         descriptionUrl: {
//           push: relativePaths,
//         },
//       },
//     });

//     successResponse(res, { jobId, jdUrls: relativePaths }, {}, 'Job Descriptions uploaded successfully');
//     return;
//   } catch (error) {
//     console.log(error)
//     errorResponse(res, {}, error, 'Upload failed');
//     return;
//   }
// };

// Delete Job Description
// export const deleteJobDescription = async (req: Request, res: Response) => {
//   try {
//     const { jobId } = req.params;
//     const { filename } = req.body;

//     if (!filename) {
//       errorResponse(res, {}, {}, 'Filename is required', 400);
//       return;
//     }

//     // Get the job
//     const job = await prisma.job.findUnique({ where: { id: jobId } });

//     if (!job) {
//       errorResponse(res, {}, {}, 'Job not found', 404);
//       return;
//     }

//     const fullPath = path.join(__dirname, '../uploads/JobDescription', jobId, filename);
//     const relativePath = path.join('uploads', 'JobDescription', jobId, filename).replace(/\\/g, '/');

//     if (!job.descriptionUrl.includes(relativePath)) {
//       errorResponse(res, {}, {}, 'File not associated with this job', 400);
//       return;
//     }

//     // Delete file from filesystem
//     if (fs.existsSync(fullPath)) {
//       fs.unlinkSync(fullPath);
//     }

//     // Remove path from descriptionUrl array
//     const updatedUrls = job.descriptionUrl.filter((url: any) => url !== relativePath);

//     await prisma.job.update({
//       where: { id: jobId },
//       data: {
//         descriptionUrl: updatedUrls,
//       },
//     });

//     successResponse(res, {}, 'Job Description deleted successfully');
//   } catch (error) {
//     errorResponse(res, error, 'Failed to delete JD file');
//   }
// };