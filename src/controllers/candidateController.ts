import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { successResponse, errorResponse } from '../utils/response';
import { Parser } from 'json2csv';

export const getAllCandidates = async (req: Request, res: Response) => {
  try {
    const {
      page = '1',
      limit = '10',
      search = '',
      jobId,
      countryId,
      projectId,
      skillIds, // Changed from 'skills' to 'skillIds' to match schema
      sortBy = 'createdAt',
      order = 'desc',
      status, // Added status filter
    } = req.query;

    const pageNumber = parseInt(page as string, 10);
    const pageSize = parseInt(limit as string, 10);
    const skip = (pageNumber - 1) * pageSize;

    // Build the where clause for CandidateJob
    const candidateJobWhere: any = {
      isActive: true,
      deletedAt: null,
      candidate: {
        isActive: true,
        deletedAt: null,
      },
    };

    // 🔍 Search: firstName, lastName, or email
    if (search) {
      candidateJobWhere.candidate.OR = [
        { firstName: { contains: search as string, mode: 'insensitive' } },
        { lastName: { contains: search as string, mode: 'insensitive' } },
        { email: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    // 🎯 Filter by job ID (UUID string, not number)
    if (jobId) {
      candidateJobWhere.jobId = jobId as string;
    }

    // 🎯 Filter by status
    if (status) {
      candidateJobWhere.status = status as string;
    }

    // 🌍 Filter by country/project through job relation
    if (countryId || projectId || skillIds) {
      candidateJobWhere.job = {};
      
      if (countryId) {
        candidateJobWhere.job.countryId = countryId as string; // UUID string
      }
      
      if (projectId) {
        candidateJobWhere.job.projectId = projectId as string; // UUID string
      }

      // 🎯 Filter by skills through job relation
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

    // ✅ Validate and apply sort field
    const allowedSortFields = ['createdAt', 'updatedAt', 'status', 'testSentAt', 'testCompletedAt'];
    let orderBy: any = { createdAt: order as 'asc' | 'desc' }; // default

    if (allowedSortFields.includes(sortBy as string)) {
      if (sortBy === 'createdAt' || sortBy === 'updatedAt' || sortBy === 'status' || sortBy === 'testSentAt' || sortBy === 'testCompletedAt') {
        orderBy = { [sortBy as string]: order as 'asc' | 'desc' };
      }
    }

    // 🧠 Query data and count
    const [candidateJobs, total] = await Promise.all([
      prisma.candidateJob.findMany({
        skip,
        take: pageSize,
        orderBy,
        where: candidateJobWhere,
        include: {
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
          // job: {
          //   select: {
          //     id: true,
          //     description: true,
          //     jobSummary: true,
          //     isActive: true,
          //     jobRole: {
          //       select: {
          //         id: true,
          //         name: true,
          //       },
          //     },
          //     jobType: {
          //       select: {
          //         id: true,
          //         name: true,
          //       },
          //     },
          //     country: {
          //       select: {
          //         id: true,
          //         name: true,
          //         currency: true,
          //         currencySymbol: true,
          //       },
          //     },
          //     project: {
          //       select: {
          //         id: true,
          //         name: true,
          //       },
          //     },
          //     employmentType: {
          //       select: {
          //         id: true,
          //         name: true,
          //       },
          //     },
          //     workingCondition: {
          //       select: {
          //         id: true,
          //         name: true,
          //       },
          //     },
          //     jobSkills: {
          //       where: {
          //         isActive: true,
          //       },
          //       select: {
          //         id: true,
          //         type: true,
          //         skill: {
          //           select: {
          //             id: true,
          //             name: true,
          //           },
          //         },
          //         skillLevel: {
          //           select: {
          //             id: true,
          //             name: true,
          //             minExp: true,
          //             maxExp: true,
          //           },
          //         },
          //       },
          //     },
          //     jobDetails: {
          //       select: {
          //         id: true,
          //         minSalary: true,
          //         maxSalary: true,
          //         workingConditionNote: true,
          //         jobDetailQualifications: {
          //           where: {
          //             isActive: true,
          //           },
          //           select: {
          //             qualification: {
          //               select: {
          //                 id: true,
          //                 name: true,
          //               },
          //             },
          //           },
          //         },
          //       },
          //     },
          //   },
          // },
          resumes: {
            where: {
              isActive: true,
            },
            select: {
              id: true,
              resumeUrl: true,
              parsedData: true,
              uploadedAt: true,
            },
            orderBy: {
              uploadedAt: 'desc',
            },
          },
          testReports: {
            where: {
              isActive: true,
            },
            select: {
              id: true,
              reportData: true,
              score: true,
              passed: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: {
              createdAt: 'desc',
            },
          },
        },
      }),
      prisma.candidateJob.count({ where: candidateJobWhere }),
    ]);

    // Transform the data for better frontend consumption
    const candidates = candidateJobs.map(candidateJob => ({
      candidateJobId: candidateJob.id,
      status: candidateJob.status,
      testLink: candidateJob.testLink,
      testSentAt: candidateJob.testSentAt,
      testCompletedAt: candidateJob.testCompletedAt,
      appliedAt: candidateJob.createdAt,
      updatedAt: candidateJob.updatedAt,
      candidate: candidateJob.candidate,
      // job: {
      //   ...candidateJob.job,
      //   skills: candidateJob.job?.jobSkills?.map(jobSkill => ({
      //     id: jobSkill.skill.id,
      //     name: jobSkill.skill.name,
      //     type: jobSkill.type,
      //     level: jobSkill.skillLevel,
      //   })) || [],
      //   qualifications: candidateJob.job?.jobDetails?.jobDetailQualifications?.map(jdq => ({
      //     id: jdq.qualification.id,
      //     name: jdq.qualification.name,
      //   })) || [],
      // },
      resumes: candidateJob.resumes,
      testReports: candidateJob.testReports,
      latestTestScore: candidateJob.testReports?.[0]?.score || null,
      latestTestPassed: candidateJob.testReports?.[0]?.passed || null,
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
      projectId,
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
      candidateJobWhere.status = status as string;
    }

    if (countryId || projectId || skillIds) {
      candidateJobWhere.job = {};
      
      if (countryId) {
        candidateJobWhere.job.countryId = countryId as string;
      }
      
      if (projectId) {
        candidateJobWhere.job.projectId = projectId as string;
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
            project: {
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
        ?.filter(js => js.type === 'PRIMARY')
        ?.map(js => `${js.skill.name} (${js.skillLevel.name})`)
        ?.join(', ') || '';

      const secondarySkills = job?.jobSkills
        ?.filter(js => js.type === 'SECONDARY')
        ?.map(js => `${js.skill.name} (${js.skillLevel.name})`)
        ?.join(', ') || '';

      // Extract qualifications
      const qualifications = job?.jobDetails?.jobDetailQualifications
        ?.map(jdq => jdq.qualification.name)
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
        applicationStatus: candidateJob.status,
        appliedAt: candidateJob.createdAt.toISOString(),
        testLink: candidateJob.testLink ?? '',
        testSentAt: candidateJob.testSentAt?.toISOString() ?? '',
        testCompletedAt: candidateJob.testCompletedAt?.toISOString() ?? '',
        
        // Job Information
        jobId: job?.id ?? '',
        jobRole: job?.jobRole?.name ?? '',
        jobType: job?.jobType?.name ?? '',
        country: job?.country?.name ?? '',
        project: job?.project?.name ?? '',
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
      { label: 'Project', value: 'project' },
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