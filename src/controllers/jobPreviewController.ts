import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { errorResponse, successResponse } from '../utils/response';
import { JOB_MESSAGES } from '../constants/messages';
import { HTTP_STATUS } from '../constants/statusCodes';
import { whyJoinUs } from '../constants/data';
import { generatePdfFromTemplate } from '../services/pdfGeneratorService';
import path from 'path';
import { uploadToS3 } from '../services/S3UploadService';
import { JobStatus } from '../constants/enums';

// Utility to derive currency from country name
const getCurrencyByCountry = (country: string): string => {
  const currencyMap: Record<string, string> = {
    India: 'INR',
    USA: 'USD',
    Canada: 'CAD',
    Colombia: 'COP',
    Serbia: 'RSD'
  };
  return currencyMap[country] || '';
};

export const getJobPreviewById = async (req: Request, res: Response) => {
  try {
    const job = await prisma.job.findUnique({
      where: { id: req.params.id },
      include: {
        jobRole: true,
        country: true,
        jobType: true,
        project: true,
        employmentType: true,
        workingCondition: true,
        jobSkills: {
          include: { skill: true, skillLevel: true }
        },
        jobDetails: {
          include: {
            jobDetailQualifications: {
              include: { qualification: true }
            }
          }
        },
        currentStatus: true,
        jobStatuses: true
      }
    });

    if (!job) {
       errorResponse(res, {}, {}, JOB_MESSAGES.JOB_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
       return
    }

    const jobDetail = job.jobDetails?.[0]; // Assuming 1 jobDetail per job (can adjust if needed)

    const responseDto = {
      id: job.id,
      jobSummary: job.jobSummary,
      description: job.description,
      descriptionUrl: job.descriptionUrl,

      jobRole: job.jobRole.name,
      country: job.country.name,
      jobType: job.jobType.name,
      project: job.project.name,
      employmentType: job.employmentType?.name ?? null,
      workingCondition: job.workingCondition?.name ?? null,

      workingConditionNote: jobDetail?.workingConditionNote ?? null,
      minSalary: jobDetail?.minSalary ?? null,
      maxSalary: jobDetail?.maxSalary ?? null,
      currency: job.country.currency ?? null,
      currencySymbol: job.country.currencySymbol ?? null,


      qualifications:
        jobDetail?.jobDetailQualifications.map((q: any) => q.qualification.name) ?? [],

      skills: job.jobSkills.map((js: any) => ({
        name: js.skill.name,
        type: js.type,
        level: js.skillLevel.name,
        minExp: js.skillLevel.minExp,
        maxExp: js.skillLevel.maxExp,
      })),

      isTestRequired: job.isTestRequired,
      currentStatus: job.currentStatus?.status ?? null,
      statusHistory: job.jobStatuses.map((s: any) => ({
        status: s.status,
        updatedAt: s.updatedAt.toISOString()
      })),
      whyJoinUs,

      createdAt: job.createdAt.toISOString(),
      updatedAt: job.updatedAt.toISOString()
    };

     successResponse(res, responseDto, {}, "Fetched!", HTTP_STATUS.OK);
     return
  } catch (error) {
    console.error('getJobPreviewById error:', error);
     errorResponse(res, {}, error, 'Something went wrong!', HTTP_STATUS.INTERNAL_SERVER_ERROR);
     return
  }
};

// Preview All Jobs
export const getAllJobsPreview = async (req: Request, res: Response) => {
    try {
      const {
        search,
        roleId,
        countryId,
        status,
        page = 1,
        perPage = 10
      } = req.query;
  
      const filters: any = {
        isActive: true
      };
  
      if (roleId) filters.jobRoleId = roleId;
      if (countryId) filters.countryId = countryId;
  
      if (search) {
        filters.OR = [
          { jobSummary: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } }
        ];
      }
  
      // Fetch jobs with filters and pagination
      const jobs = await prisma.job.findMany({
        where: filters,
        include: {
          jobRole: true,
          country: true,
          jobType: true,
          project: true,
          employmentType: true,
          workingCondition: true,
          jobSkills: { include: { skill: true, skillLevel: true } },
          jobDetails: {
            include: {
              jobDetailQualifications: { include: { qualification: true } }
            }
          },
          currentStatus: true,
          jobStatuses: true
        },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(perPage),
        take: Number(perPage)
      });
  
      // Optional: filter by currentStatus name
      const filteredJobs = status
        ? jobs.filter((j: any) => j.currentStatus?.status === status)
        : jobs;
  
      const formatted = filteredJobs.map((job: any) => {
        const jobDetail = job.jobDetails?.[0];
  
        return {
          id: job.id,
          jobSummary: job.jobSummary,
          description: job.description,
          descriptionUrl: job.descriptionUrl,
  
          jobRole: job.jobRole.name,
          country: job.country.name,
          jobType: job.jobType.name,
          project: job.project.name,
          employmentType: job.employmentType?.name ?? null,
          workingCondition: job.workingCondition?.name ?? null,
  
          workingConditionNote: jobDetail?.workingConditionNote ?? null,
          minSalary: jobDetail?.minSalary ?? null,
          maxSalary: jobDetail?.maxSalary ?? null,
          currency: getCurrencyByCountry(job.country.name),
  
          qualifications:
            jobDetail?.jobDetailQualifications.map((q: any) => q.qualification.name) ?? [],
  
          skills: job.jobSkills.map((js: any) => ({
            name: js.skill.name,
            type: js.type,
            level: js.skillLevel.name
          })),
  
          isTestRequired: job.isTestRequired,
          currentStatus: job.currentStatus?.status ?? null,
          statusHistory: job.jobStatuses.map((s: any) => ({
            status: s.status,
            updatedAt: s.updatedAt.toISOString()
          })),
          whyJoinUs,
  
          createdAt: job.createdAt.toISOString(),
          updatedAt: job.updatedAt.toISOString()
        };
      });
  
       successResponse(res, {
        total: formatted.length,
        page: Number(page),
        perPage: Number(perPage),
        data: formatted
      });
      return
    } catch (error) {
      console.error('getAllJobsPreview error:', error);
       errorResponse(res, {}, error, 'Something went wrong!', HTTP_STATUS.INTERNAL_SERVER_ERROR);
       return
    }
  };
  

  export const generateJobDescriptionPdf = async (req: Request, res: Response) => {
    try {
      const jobId = req.params.id;
  
      // Fetch job with full preview data
      const job = await prisma.job.findUnique({
        where: { id: jobId },
        include: {
          jobRole: true,
          country: true,
          jobType: true,
          project: true,
          employmentType: true,
          workingCondition: true,
          jobDetails: {
            include: {
              jobDetailQualifications: {
                include: {
                  qualification: true
                }
              }
            }
          },
          jobSkills: {
            include: {
              skill: true,
              skillLevel: true
            }
          },
          currentStatus: true
        }
      });
  
      if (!job) {
         errorResponse(res, {}, {}, 'Job not found', HTTP_STATUS.NOT_FOUND);
         return
      }

  
      // Generate the PDF from HTML template
      const htmlTemplatePath = path.join(__dirname, '../templates/JD-template-basic.html');

      const pdfBuffer = await generatePdfFromTemplate(htmlTemplatePath, jobId);
  
      // Upload the PDF to S3
      const year = new Date().getFullYear();
      const fileName = `Vrize-JD-${job.jobRole.name.replace(/\s+/g, '-')}.pdf`;
      const { url } = await uploadToS3({
        buffer: pdfBuffer,
        keyPrefix: `job-descriptions/${year}/${jobId}/`,
        fileName,
        contentType: 'application/pdf'
      });

     // 1. Create new JobStatus record
      const newStatus = await prisma.jobStatus.create({
        data: {
          status: JobStatus.OPEN, // enum value from JobStatusValue
          isActive: true,
          jobId: jobId,
          createdById: req.user?.id,
          updatedById: req.user?.id,
        },
      });

      // 2. Update the Job with descriptionUrl and set currentStatusId
      await prisma.job.update({
        where: { id: jobId },
        data: {
          descriptionUrl: url,
          currentStatusId: newStatus.id,
        },
      });
  
       successResponse(res, { jdUrl: url }, {}, "JD Generated and Updated", HTTP_STATUS.OK);
       return
    } catch (error) {
      console.error('JD PDF generation error:', error);
       errorResponse(res, {}, error, 'Failed to generate JD PDF', HTTP_STATUS.INTERNAL_SERVER_ERROR);
       return
    }
  };