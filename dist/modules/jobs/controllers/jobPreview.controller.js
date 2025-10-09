"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateJobDescriptionPdf = exports.getAllJobsPreview = exports.getJobPreviewById = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const messages_1 = require("../../../constants/messages");
const statusCodes_1 = require("../../../constants/statusCodes");
const data_1 = require("../../../constants/data");
const pdfGeneratorService_1 = require("../../../services/pdfGeneratorService");
const path_1 = __importDefault(require("path"));
const S3UploadService_1 = require("../../../services/S3UploadService");
const client_1 = require("@prisma/client");
const getJobPreviewById = async (req, res) => {
    try {
        const job = await db_1.prisma.job.findUnique({
            where: { id: req.params.id },
            include: {
                jobRole: true,
                country: true,
                jobType: true,
                customer: true,
                employmentType: true,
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
            (0, response_1.errorResponse)(res, {}, {}, messages_1.JOB_MESSAGES.JOB_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        const jobDetail = job.jobDetails; // Assuming 1 jobDetail per job (can adjust if needed)
        const responseDto = {
            id: job.id,
            jobSummary: job.jobSummary,
            description: job.description,
            descriptionUrl: job.descriptionUrl,
            jobRole: job.jobRole.name,
            country: job.country.name,
            jobType: job.jobType.name,
            customer: job.customer.name,
            employmentType: job.employmentType?.name ?? null,
            minSalary: jobDetail?.minSalary ?? null,
            maxSalary: jobDetail?.maxSalary ?? null,
            currency: job.country.currency ?? null,
            currencySymbol: job.country.currencySymbol ?? null,
            qualifications: jobDetail?.jobDetailQualifications.map((q) => q.qualification.name) ?? [],
            skills: job.jobSkills.map((js) => ({
                name: js.skill.name,
                type: js.type,
                level: js.skillLevel.name,
                minExp: js.skillLevel.minExp,
                maxExp: js.skillLevel.maxExp,
            })),
            isTestRequired: job.isTestRequired,
            currentStatus: job.currentStatus?.status ?? null,
            statusHistory: job.jobStatuses.map((s) => ({
                status: s.status,
                updatedAt: s.updatedAt.toISOString()
            })),
            whyJoinUs: data_1.whyJoinUs,
            createdAt: job.createdAt.toISOString(),
            updatedAt: job.updatedAt.toISOString()
        };
        (0, response_1.successResponse)(res, responseDto, {}, "Fetched!", statusCodes_1.HTTP_STATUS.OK);
        return;
    }
    catch (error) {
        console.error('getJobPreviewById error:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Something went wrong!', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.getJobPreviewById = getJobPreviewById;
// Preview All Jobs
const getAllJobsPreview = async (req, res) => {
    try {
        const { search, roleId, countryId, status, page = 1, perPage = 10 } = req.query;
        const filters = {
            isActive: true
        };
        if (roleId)
            filters.jobRoleId = roleId;
        if (countryId)
            filters.countryId = countryId;
        if (search) {
            filters.OR = [
                { jobSummary: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } }
            ];
        }
        // Fetch jobs with filters and pagination
        const jobs = await db_1.prisma.job.findMany({
            where: filters,
            include: {
                jobRole: true,
                country: true,
                jobType: true,
                customer: true,
                employmentType: true,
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
            ? jobs.filter((j) => j.currentStatus?.status === status)
            : jobs;
        const formatted = filteredJobs.map((job) => {
            const jobDetail = job.jobDetails;
            return {
                id: job.id,
                jobSummary: job.jobSummary,
                description: job.description,
                descriptionUrl: job.descriptionUrl,
                jobRole: job.jobRole.name,
                country: job.country.name,
                jobType: job.jobType.name,
                customer: job.customer.name,
                employmentType: job.employmentType?.name ?? null,
                minSalary: jobDetail?.minSalary ?? null,
                maxSalary: jobDetail?.maxSalary ?? null,
                currency: job.country.currency,
                currencySymbol: job.country.currencySymbol,
                qualifications: jobDetail?.jobDetailQualifications.map((q) => q.qualification.name) ?? [],
                skills: job.jobSkills.map((js) => ({
                    name: js.skill.name,
                    type: js.type,
                    level: js.skillLevel.name
                })),
                isTestRequired: job.isTestRequired,
                currentStatus: job.currentStatus?.status ?? null,
                statusHistory: job.jobStatuses.map((s) => ({
                    status: s.status,
                    updatedAt: s.updatedAt.toISOString()
                })),
                whyJoinUs: data_1.whyJoinUs,
                createdAt: job.createdAt.toISOString(),
                updatedAt: job.updatedAt.toISOString()
            };
        });
        (0, response_1.successResponse)(res, {
            total: formatted.length,
            page: Number(page),
            perPage: Number(perPage),
            data: formatted
        });
        return;
    }
    catch (error) {
        console.error('getAllJobsPreview error:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Something went wrong!', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.getAllJobsPreview = getAllJobsPreview;
const generateJobDescriptionPdf = async (req, res) => {
    try {
        const jobId = req.params.id;
        // Fetch job with full preview data
        const job = await db_1.prisma.job.findUnique({
            where: { id: jobId },
            include: {
                jobRole: true,
                country: true,
                jobType: true,
                customer: true,
                employmentType: true,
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
            (0, response_1.errorResponse)(res, {}, {}, 'Job not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        if (!req.user?.id) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Generate the PDF from HTML template
        const htmlTemplatePath = path_1.default.join(__dirname, '../../../templates/JD-template-basic.html');
        const pdfBuffer = await (0, pdfGeneratorService_1.generatePdfFromTemplate)(htmlTemplatePath, jobId);
        // Upload the PDF to S3
        const year = new Date().getFullYear();
        const fileName = `Vrize-JD-${job.jobRole.name.replace(/\s+/g, '-')}.pdf`;
        const { url } = await (0, S3UploadService_1.uploadToS3)({
            buffer: pdfBuffer,
            keyPrefix: `job-descriptions/${year}/${jobId}/`,
            fileName,
        });
        // 1. Create new JobStatus record
        const newStatus = await db_1.prisma.jobStatus.create({
            data: {
                status: client_1.JobStatusValue.OPEN, // enum value from JobStatusValue
                isActive: true,
                jobId: jobId,
                createdById: req.user?.id,
                updatedById: req.user?.id,
            },
        });
        // 2. Update the Job with descriptionUrl and set currentStatusId
        await db_1.prisma.job.update({
            where: { id: jobId },
            data: {
                descriptionUrl: url,
                currentStatusId: newStatus.id,
            },
        });
        (0, response_1.successResponse)(res, { jdUrl: url }, {}, "JD Generated and Updated", statusCodes_1.HTTP_STATUS.OK);
        return;
    }
    catch (error) {
        console.error('JD PDF generation error:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to generate JD PDF', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.generateJobDescriptionPdf = generateJobDescriptionPdf;
