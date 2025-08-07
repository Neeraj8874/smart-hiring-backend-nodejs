import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';
import { AUTH_MESSAGES, JOB_MESSAGES } from '../../../constants/messages';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { JobStatusValue } from '@prisma/client';


// CREATE
export const createJob = async (req: Request, res: Response) => {
  
  const { jobRoleId, jobTypeId, projectId, countryId, isTestRequired } = req.body;

  if (!jobRoleId || !jobTypeId || !projectId || !countryId || typeof isTestRequired !== 'boolean') {
    errorResponse(res, {}, {}, 'Missing Required Fields', HTTP_STATUS.BAD_REQUEST)
    return;
  }

  try {

    const userId = req.user?.id

    if (!userId) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Validate foreign keys exist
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


    // Step 1: Create the job
    const job = await prisma.job.create({
      data: {
        jobRoleId,
        jobTypeId,
        projectId,
        countryId,
        isTestRequired,
        isActive: true,
      },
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
    const jobUpdates = await prisma.job.update({
      where: { id: job.id },
      data: {
        currentStatusId: jobStatus.id,
      },
      include: {
        jobRole: true,
        country: true,
        jobType: true,
        project: true,
        currentStatus: true,
      },
    });

    successResponse(res, jobUpdates, {}, JOB_MESSAGES.JOB_CREATED, HTTP_STATUS.OK);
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