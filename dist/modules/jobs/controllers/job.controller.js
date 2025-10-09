"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateAiJobDescription = exports.updateJobWithJD = exports.createJobWithJD = exports.updateJobStatus = exports.updateJob = exports.getJobById = exports.fetchAllJobs = exports.getAllJobs = exports.createJob = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const messages_1 = require("../../../constants/messages");
const statusCodes_1 = require("../../../constants/statusCodes");
const client_1 = require("@prisma/client");
// Utility function to generate next job ID
const generateNextJobId = async () => {
    const result = await db_1.prisma.$queryRaw `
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
const createJob = async (req, res) => {
    const { jobRoleId, jobTypeId, customerId, countryId, isTestRequired = true, description, descriptionUrl, jobSummary, employmentTypeId, skills, jobDetails, seniorityLevelId, totalPositions, departmentId, domainId, keyResp, projectIds = [], } = req.body;
    // Validate mandatory fields
    if (!jobRoleId || !jobTypeId || !customerId || !countryId) {
        (0, response_1.errorResponse)(res, {}, {}, 'Missing Required Fields: jobRoleId, jobTypeId, customerId, countryId are mandatory', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
        return;
    }
    try {
        const userId = req.user?.id;
        if (!userId) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Validate mandatory foreign keys exist
        const [jobRole, jobType, customer, country] = await Promise.all([
            db_1.prisma.jobRole.findUnique({ where: { id: jobRoleId } }),
            db_1.prisma.jobType.findUnique({ where: { id: jobTypeId } }),
            db_1.prisma.customer.findUnique({ where: { id: customerId } }),
            db_1.prisma.country.findUnique({ where: { id: countryId } }),
        ]);
        if (!jobRole) {
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid jobRoleId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!jobType) {
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid jobTypeId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!customer) {
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid customerId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!country) {
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid countryId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Validate optional foreign keys if provided
        if (employmentTypeId) {
            const employmentType = await db_1.prisma.employmentType.findUnique({
                where: { id: employmentTypeId }
            });
            if (!employmentType) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid employmentTypeId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (seniorityLevelId) {
            const seniorityLevel = await db_1.prisma.seniorityLevel.findUnique({
                where: { id: seniorityLevelId }
            });
            if (!seniorityLevel) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid seniorityLevelId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (totalPositions) {
            if (typeof totalPositions !== 'number') {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid totalPositions', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (departmentId) {
            const department = await db_1.prisma.department.findUnique({
                where: { id: departmentId }
            });
            if (!department) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid departmentId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (domainId) {
            const domain = await db_1.prisma.domain.findUnique({
                where: { id: domainId }
            });
            if (!domain) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid domainId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate skills if provided
        if (Array.isArray(skills)) {
            for (const skill of skills) {
                const { skillId, skillLevelId, type } = skill;
                if (!skillId || !skillLevelId || !type) {
                    (0, response_1.errorResponse)(res, {}, {}, 'Each skill must have skillId, skillLevelId, and type', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                // Validate skillId exists
                const skillExists = await db_1.prisma.skill.findUnique({ where: { id: skillId } });
                if (!skillExists) {
                    (0, response_1.errorResponse)(res, {}, {}, `Skill with id ${skillId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                // Validate skillLevelId exists
                const levelExists = await db_1.prisma.skillLevel.findUnique({ where: { id: skillLevelId } });
                if (!levelExists) {
                    (0, response_1.errorResponse)(res, {}, {}, `SkillLevel with id ${skillLevelId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                // Validate type is valid SkillType enum
                if (!['PRIMARY', 'SECONDARY'].includes(type)) {
                    (0, response_1.errorResponse)(res, {}, {}, `Invalid skill type: ${type}`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
            }
        }
        // Validate jobDetails if provided
        if (jobDetails) {
            const { minQualificationIds = [], benefitsPerksIds = [] } = jobDetails;
            if (Array.isArray(minQualificationIds)) {
                for (const qualificationId of minQualificationIds) {
                    const qualification = await db_1.prisma.qualification.findUnique({
                        where: { id: qualificationId }
                    });
                    if (!qualification) {
                        (0, response_1.errorResponse)(res, {}, {}, `Qualification with id ${qualificationId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                        return;
                    }
                }
            }
            if (Array.isArray(benefitsPerksIds)) {
                for (const benefitsPerksId of benefitsPerksIds) {
                    const benefitsPerks = await db_1.prisma.benefitsPerks.findUnique({
                        where: { id: benefitsPerksId }
                    });
                    if (!benefitsPerks) {
                        (0, response_1.errorResponse)(res, {}, {}, `BenefitsPerks with id ${benefitsPerksId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                        return;
                    }
                }
            }
        }
        // Step 1: Generate next job ID
        const nextJobId = await generateNextJobId();
        // Step 2: Create the job with all provided data
        const jobData = {
            jobId: nextJobId,
            jobRoleId,
            jobTypeId,
            customerId,
            countryId,
            isTestRequired: typeof isTestRequired === 'boolean' ? isTestRequired : true,
            isActive: true,
        };
        // Add optional fields if provided
        if (description !== undefined)
            jobData.description = description;
        if (descriptionUrl !== undefined)
            jobData.descriptionUrl = descriptionUrl;
        if (jobSummary !== undefined)
            jobData.jobSummary = jobSummary;
        if (employmentTypeId !== undefined)
            jobData.employmentTypeId = employmentTypeId;
        if (seniorityLevelId !== undefined)
            jobData.seniorityLevelId = seniorityLevelId;
        if (totalPositions !== undefined)
            jobData.totalPositions = totalPositions;
        if (departmentId !== undefined)
            jobData.departmentId = departmentId;
        if (domainId !== undefined)
            jobData.domainId = domainId;
        if (keyResp !== undefined)
            jobData.keyResp = keyResp;
        const job = await db_1.prisma.job.create({
            data: jobData,
        });
        // Step 2: Create JobStatus entry with "Draft"
        const jobStatus = await db_1.prisma.jobStatus.create({
            data: {
                status: client_1.JobStatusValue.DRAFT,
                jobId: job.id,
                createdById: userId,
                updatedById: userId,
            },
        });
        // Step 3: Update job with currentStatusId
        const updatedJob = await db_1.prisma.job.update({
            where: { id: job.id },
            data: {
                currentStatusId: jobStatus.id,
            },
        });
        // Step 4: Create jobSkills if provided
        if (Array.isArray(skills) && skills.length > 0) {
            const skillsData = skills.map((skill) => ({
                jobId: job.id,
                skillId: skill.skillId,
                skillLevelId: skill.skillLevelId,
                type: skill.type,
            }));
            await db_1.prisma.jobSkill.createMany({ data: skillsData });
        }
        // Step 4.5: Create jobProjects if provided
        if (Array.isArray(projectIds) && projectIds.length > 0) {
            const projectData = projectIds.map((projectId) => ({
                jobId: job.id,
                projectId: projectId,
            }));
            await db_1.prisma.jobProject.createMany({ data: projectData });
        }
        // Step 5: Create jobDetails if provided
        if (jobDetails) {
            const { minSalary, maxSalary, minQualificationIds = [], benefitsPerksIds = [] } = jobDetails;
            const jobDetailData = {
                jobId: job.id,
                isActive: true,
            };
            if (minSalary !== undefined)
                jobDetailData.minSalary = minSalary;
            if (maxSalary !== undefined)
                jobDetailData.maxSalary = maxSalary;
            const jobDetail = await db_1.prisma.jobDetail.create({
                data: jobDetailData,
            });
            // Create qualifications mapping if provided
            if (minQualificationIds.length > 0) {
                const qualificationsData = minQualificationIds.map((qualificationId) => ({
                    jobDetailId: jobDetail.id,
                    qualificationId,
                }));
                await db_1.prisma.jobDetailQualification.createMany({ data: qualificationsData });
            }
            // Handle benefits perks - create many-to-many relationships
            if (benefitsPerksIds && benefitsPerksIds.length > 0) {
                // Create JobDetailBenefitsPerks junction records
                const benefitsPerksData = benefitsPerksIds.map((benefitsPerksId) => ({
                    jobDetailId: jobDetail.id,
                    benefitsPerksId: benefitsPerksId,
                }));
                await db_1.prisma.jobDetailBenefitsPerks.createMany({ data: benefitsPerksData });
            }
        }
        // Step 6: Fetch complete job with all relations
        const completeJob = await db_1.prisma.job.findUnique({
            where: { id: job.id },
            include: {
                jobRole: true,
                country: true,
                jobType: true,
                customer: true,
                employmentType: true,
                currentStatus: true,
                seniorityLevel: true,
                department: true,
                domain: true,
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
                        },
                        jobDetailBenefitsPerks: {
                            include: {
                                benefitsPerks: true
                            }
                        }
                    }
                },
                jobProjects: {
                    select: {
                        project: {
                            select: {
                                id: true,
                                name: true
                            }
                        }
                    }
                }
            },
        });
        (0, response_1.successResponse)(res, completeJob, {}, messages_1.JOB_MESSAGES.JOB_CREATED, statusCodes_1.HTTP_STATUS.CREATED);
    }
    catch (error) {
        console.error(error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to create job', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.createJob = createJob;
// Fetch All Jobs
const getAllJobs = async (req, res) => {
    try {
        const { page = '1', limit = '10', search = '', sortBy = 'createdAt', order = 'desc', jobRoleId, jobTypeId, customerId, countryId, skillId, skillLevelId, skillType, qualificationId, minSalary, maxSalary, seniorityLevelId, totalPositions, departmentId, domainId, status, // JobStatusValue: DRAFT | OPEN | CLOSED
         } = req.query;
        const pageNumber = parseInt(page, 10);
        const pageSize = parseInt(limit, 10);
        const skip = (pageNumber - 1) * pageSize;
        // Base where clause
        const whereClause = {
            isActive: true,
            deletedAt: null,
        };
        // Optional filters
        if (jobRoleId)
            whereClause.jobRoleId = jobRoleId;
        if (jobTypeId)
            whereClause.jobTypeId = jobTypeId;
        if (customerId)
            whereClause.customerId = customerId;
        if (countryId)
            whereClause.countryId = countryId;
        if (skillId || skillLevelId || skillType) {
            whereClause.jobSkills = {
                some: {
                    ...(skillId ? { skillId: skillId } : {}),
                    ...(skillLevelId ? { skillLevelId: skillLevelId } : {}),
                    ...(skillType ? { type: skillType } : {}),
                    isActive: true,
                },
            };
        }
        if (seniorityLevelId)
            whereClause.seniorityLevelId = seniorityLevelId;
        if (totalPositions)
            whereClause.totalPositions = totalPositions;
        if (departmentId)
            whereClause.departmentId = departmentId;
        if (domainId)
            whereClause.domainId = domainId;
        // Salary filters
        if (minSalary || maxSalary || qualificationId) {
            whereClause.jobDetail = {};
        }
        if (minSalary) {
            whereClause.jobDetail.minSalary = {
                gte: parseInt(minSalary),
            };
        }
        if (maxSalary) {
            whereClause.jobDetail.maxSalary = {
                lte: parseInt(maxSalary),
            };
        }
        if (qualificationId) {
            whereClause.jobDetail.jobDetailQualifications = {
                some: {
                    qualificationId: qualificationId,
                },
            };
        }
        // Search logic
        if (search) {
            whereClause.OR = [
                { description: { contains: search, mode: 'insensitive' } },
                { jobSummary: { contains: search, mode: 'insensitive' } },
                {
                    jobRole: {
                        name: { contains: search, mode: 'insensitive' },
                    },
                },
                {
                    jobType: {
                        name: { contains: search, mode: 'insensitive' },
                    },
                },
                {
                    country: {
                        name: { contains: search, mode: 'insensitive' },
                    },
                },
                {
                    customer: {
                        name: { contains: search, mode: 'insensitive' },
                    },
                },
                {
                    jobSkills: {
                        some: {
                            skill: {
                                name: { contains: search, mode: 'insensitive' },
                            },
                        },
                    },
                },
                {
                    jobDetails: {
                        jobDetailQualifications: {
                            some: {
                                qualification: {
                                    name: { contains: search, mode: 'insensitive' },
                                },
                            },
                        },
                    },
                },
                {
                    seniorityLevel: {
                        name: { contains: search, mode: 'insensitive' },
                    },
                },
                {
                    department: {
                        name: { contains: search, mode: 'insensitive' },
                    },
                },
                {
                    domain: {
                        name: { contains: search, mode: 'insensitive' },
                    },
                },
                {
                    benefitsPerks: {
                        name: { contains: search, mode: 'insensitive' },
                    },
                },
            ];
        }
        // If status is provided, filter by currentStatus.status
        const includeClause = {
            jobRole: true,
            jobType: true,
            country: true,
            customer: true,
            employmentType: true,
            currentStatus: true,
            seniorityLevel: true,
            department: true,
            domain: true,
            jobDetails: {
                select: {
                    id: true,
                    isActive: true,
                    jobDetailBenefitsPerks: {
                        where: { isActive: true },
                        include: {
                            benefitsPerks: {
                                select: {
                                    id: true,
                                    name: true,
                                    description: true,
                                    isActive: true,
                                },
                            },
                        },
                    },
                    jobDetailQualifications: {
                        where: { isActive: true },
                        include: {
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
            candidateJobs: {
                where: { isActive: true },
                include: {
                    candidate: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            email: true,
                        }
                    },
                    testReports: {
                        where: { isActive: true },
                        select: {
                            score: true,
                            passed: true,
                            createdAt: true,
                        }
                    }
                }
            },
            jobSkills: {
                where: { isActive: true },
                include: {
                    skill: true,
                    skillLevel: true, // assuming "level" is the field for SkillLevel relation
                },
            },
            jobProjects: {
                select: {
                    project: {
                        select: {
                            id: true,
                            name: true
                        }
                    }
                }
            },
        };
        const [jobs, total] = await Promise.all([
            db_1.prisma.job.findMany({
                skip,
                take: pageSize,
                where: {
                    ...whereClause,
                    ...(status
                        ? {
                            currentStatus: {
                                status: status,
                            },
                        }
                        : {}),
                },
                orderBy: {
                    [sortBy]: order === 'asc' ? 'asc' : 'desc',
                },
                include: includeClause,
            }),
            db_1.prisma.job.count({
                where: {
                    ...whereClause,
                    ...(status
                        ? {
                            currentStatus: {
                                status: status,
                            },
                        }
                        : {}),
                },
            }),
        ]);
        // Process candidate analytics for each job
        const jobsWithAnalytics = jobs.map(job => {
            const candidateJobs = job.candidateJobs || [];
            // Calculate analytics
            const analytics = {
                totalCandidates: candidateJobs.length,
                applied: candidateJobs.filter((cj) => cj.status === 'Applied').length,
                testSent: candidateJobs.filter((cj) => cj.testSentAt && !cj.testCompletedAt).length,
                testCompleted: candidateJobs.filter((cj) => cj.testCompletedAt).length,
                testPassed: candidateJobs.filter((cj) => cj.testReports && cj.testReports.some((tr) => tr.passed === true)).length,
                testFailed: candidateJobs.filter((cj) => cj.testReports && cj.testReports.some((tr) => tr.passed === false)).length,
                shortlisted: candidateJobs.filter((cj) => cj.status === 'Shortlisted').length,
                interviewed: candidateJobs.filter((cj) => cj.status === 'Interviewed').length,
                offered: candidateJobs.filter((cj) => cj.status === 'Offered').length,
                hired: candidateJobs.filter((cj) => cj.status === 'Hired').length,
                rejected: candidateJobs.filter((cj) => cj.status === 'Rejected').length,
                withdrawn: candidateJobs.filter((cj) => cj.status === 'Withdrawn').length,
                averageTestScore: candidateJobs.length > 0 ?
                    candidateJobs.reduce((sum, cj) => {
                        const scores = Array.isArray(cj.testReports) ? cj.testReports.map((tr) => tr.score).filter((s) => s !== null) : [];
                        return sum + (scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0);
                    }, 0) / candidateJobs.length : 0
            };
            // Calculate open positions: totalPositions - (hired + offerAccepted)
            const hiredCount = analytics.hired + analytics.offered; // Note: getAllJobs uses 'offered' instead of 'offerAccepted'
            const totalPositions = job.totalPositions || 1;
            const openPositions = Math.max(0, totalPositions - hiredCount);
            // Remove candidateJobs from response to keep it clean
            const { candidateJobs: _, ...jobWithoutCandidates } = job;
            return {
                ...jobWithoutCandidates,
                candidateAnalytics: analytics,
                openPositions: openPositions
            };
        });
        (0, response_1.successResponse)(res, {
            page: pageNumber,
            limit: pageSize,
            totalPages: Math.ceil(total / pageSize),
            totalItems: total,
            jobs: jobsWithAnalytics,
        }, {}, 'Jobs fetched successfully', 200);
        return;
    }
    catch (error) {
        console.error('Error fetching jobs:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to fetch jobs', 500);
        return;
    }
};
exports.getAllJobs = getAllJobs;
const fetchAllJobs = async (req, res) => {
    try {
        // Extract parameters from query string (GET) or body (POST)
        const params = req.method === 'GET' ? req.query : req.body;
        // Default values with proper typing and parsing
        const { page = 1, limit = 10, search, jobRoleIds = [], jobTypeIds = [], customerIds = [], countryIds = [], skillIds = [], skillLevelIds = [], qualificationIds = [], employmentTypeIds = [], statuses = [], minSalary, maxSalary, minSkillExp, maxSkillExp, isActive = true, isTestRequired, hasJobDetails, hasSkills, hasQualifications, createdAfter, createdBefore, updatedAfter, updatedBefore, skillTypes = [], sortBy = 'createdAt', order = 'desc', includeInactive = false, fields = [], } = params;
        // Enhanced validation
        const pageNumber = Math.max(1, Number(page) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
        if (pageNumber < 1) {
            (0, response_1.errorResponse)(res, new Error('Page must be greater than 0'), 'Invalid pagination');
            return;
        }
        if (pageSize > 100) {
            (0, response_1.errorResponse)(res, new Error('Limit cannot exceed 100'), 'Invalid limit');
            return;
        }
        const skip = (pageNumber - 1) * pageSize;
        // Base where clause - Fixed isActive logic
        const whereClause = {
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
                            customer: {
                                name: { contains: searchTerm, mode: 'insensitive' },
                            },
                        },
                        // Employment type
                        {
                            employmentType: {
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
                        ...(Object.values(['DRAFT', 'OPEN', 'CLOSED', 'REOPEN']).includes(searchTerm.toUpperCase()) ? [{
                                currentStatus: {
                                    status: searchTerm.toUpperCase(),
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
            { field: 'customerId', values: customerIds },
            { field: 'countryId', values: countryIds },
            { field: 'employmentTypeId', values: employmentTypeIds },
        ];
        arrayFilters.forEach(({ field, values }) => {
            const validValues = Array.isArray(values) ? values.filter(v => v && typeof v === 'string') : [];
            if (validValues.length > 0) {
                whereClause[field] = { in: validValues };
            }
        });
        // Status filter (using currentStatus relation) - Fixed
        const validStatuses = Array.isArray(statuses)
            ? statuses.filter(s => ['DRAFT', 'OPEN', 'CLOSED', 'REOPEN'].includes(s))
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
        }
        catch (dateError) {
            (0, response_1.errorResponse)(res, dateError, 'Invalid date format in filters');
            return;
        }
        // Skills filter with support for multiple criteria - Fixed
        const validSkillIds = Array.isArray(skillIds) ? skillIds.filter(v => v && typeof v === 'string') : [];
        const validSkillLevelIds = Array.isArray(skillLevelIds) ? skillLevelIds.filter(v => v && typeof v === 'string') : [];
        const validSkillTypes = Array.isArray(skillTypes) ? skillTypes.filter(t => ['PRIMARY', 'SECONDARY'].includes(t)) : [];
        const hasSkillFilters = validSkillIds.length > 0 || validSkillLevelIds.length > 0 ||
            validSkillTypes.length > 0 || minSkillExp !== undefined || maxSkillExp !== undefined;
        if (hasSkillFilters) {
            const skillFilter = {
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
                const skillLevelFilter = {};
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
            }
            else {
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
                    }
                    else {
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
            }
            else {
                whereClause.jobSkills = { none: {} };
            }
        }
        // ✅ Enhanced sorting validation
        const validSortFields = [
            'createdAt', 'updatedAt', 'description', 'jobSummary',
            'jobRole', 'jobType', 'country', 'customer', 'employmentType',
            'minSalary', 'maxSalary', 'status'
        ];
        const safeSortBy = validSortFields.includes(sortBy) ? sortBy : 'createdAt';
        const safeOrder = order === 'asc' ? 'asc' : 'desc';
        let orderBy = {};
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
            case 'customer':
                orderBy = { customer: { name: safeOrder } };
                break;
            case 'employmentType':
                orderBy = { employmentType: { name: safeOrder } };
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
        const includeClause = {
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
            customer: {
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
            seniorityLevel: {
                select: {
                    id: true,
                    name: true,
                    minExp: true,
                    maxExp: true,
                    isActive: true,
                },
            },
            department: {
                select: {
                    id: true,
                    name: true,
                    isActive: true,
                },
            },
            domain: {
                select: {
                    id: true,
                    name: true,
                    isActive: true,
                },
            },
            jobDetails: {
                select: {
                    id: true,
                    minSalary: true,
                    maxSalary: true,
                    isActive: true,
                    jobDetailBenefitsPerks: {
                        where: { isActive: true },
                        include: {
                            benefitsPerks: {
                                select: {
                                    id: true,
                                    name: true,
                                    description: true,
                                    isActive: true,
                                },
                            },
                        },
                    },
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
            jobProjects: {
                select: {
                    project: {
                        select: {
                            id: true,
                            name: true
                        }
                    }
                }
            },
        };
        const filteredJobIds = (await db_1.prisma.job.findMany({
            where: whereClause,
            select: { id: true },
        })).map((j) => j.id);
        const [jobs, total, jobRoles, countries, customers] = await Promise.all([
            db_1.prisma.job.findMany({
                skip,
                take: pageSize,
                where: whereClause,
                orderBy,
                include: {
                    ...includeClause,
                    candidateJobs: {
                        where: { isActive: true },
                        include: {
                            candidate: {
                                select: {
                                    id: true,
                                    firstName: true,
                                    lastName: true,
                                    email: true,
                                }
                            },
                            currentStatus: {
                                select: {
                                    status: true,
                                }
                            },
                            testReports: {
                                where: { isActive: true },
                                select: {
                                    score: true,
                                    passed: true,
                                    createdAt: true,
                                }
                            },
                            _count: {
                                select: { resumes: true },
                            },
                        },
                    },
                },
            }),
            db_1.prisma.job.count({ where: whereClause }),
            db_1.prisma.jobRole.findMany({
                where: {
                    jobs: { some: { id: { in: filteredJobIds } } },
                },
                distinct: ["id"],
                select: { id: true, name: true },
            }),
            db_1.prisma.country.findMany({
                where: {
                    jobs: { some: { id: { in: filteredJobIds } } },
                },
                distinct: ["id"],
                select: { id: true, name: true },
            }),
            db_1.prisma.customer.findMany({
                where: {
                    jobs: { some: { id: { in: filteredJobIds } } },
                },
                distinct: ["id"],
                select: { id: true, name: true },
            }),
        ]);
        // 📊 Process candidate analytics for each job (same as getAllJobs)
        const enhancedJobs = jobs.map(job => {
            const candidateJobs = job.candidateJobs || [];
            // Calculate analytics using the new CandidateJobStatusValue enum
            const analytics = {
                totalCandidates: candidateJobs.length,
                applied: candidateJobs.filter((cj) => cj.currentStatus?.status === 'APPLIED').length,
                testSent: candidateJobs.filter((cj) => cj.currentStatus?.status === 'TEST_SENT').length,
                testCompleted: candidateJobs.filter((cj) => cj.currentStatus?.status === 'TEST_COMPLETED').length,
                testPassed: candidateJobs.filter((cj) => cj.currentStatus?.status === 'TEST_PASSED').length,
                testFailed: candidateJobs.filter((cj) => cj.currentStatus?.status === 'TEST_FAILED').length,
                hired: candidateJobs.filter((cj) => cj.currentStatus?.status === 'HIRED').length,
                offerSent: candidateJobs.filter((cj) => cj.currentStatus?.status === 'OFFER_SENT').length,
                offerAccepted: candidateJobs.filter((cj) => cj.currentStatus?.status === 'OFFER_ACCEPTED').length,
                offerDeclined: candidateJobs.filter((cj) => cj.currentStatus?.status === 'OFFER_DECLINED').length,
                rejected: candidateJobs.filter((cj) => cj.currentStatus?.status === 'REJECTED').length,
                onHold: candidateJobs.filter((cj) => cj.currentStatus?.status === 'ON_HOLD').length,
                closed: candidateJobs.filter((cj) => cj.currentStatus?.status === 'CLOSED').length,
                averageTestScore: candidateJobs.length > 0 ?
                    candidateJobs.reduce((sum, cj) => {
                        const scores = Array.isArray(cj.testReports) ? cj.testReports.map((tr) => tr.score).filter((s) => s !== null) : [];
                        return sum + (scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0);
                    }, 0) / candidateJobs.length : 0
            };
            // Calculate open positions: totalPositions - (hired + offerAccepted)
            const hiredCount = analytics.hired + analytics.offerAccepted;
            const totalPositions = job.totalPositions || 1;
            const openPositions = Math.max(0, totalPositions - hiredCount);
            // Remove candidateJobs from response to keep it clean
            const { candidateJobs: _, ...jobWithoutCandidates } = job;
            return {
                ...jobWithoutCandidates,
                candidateAnalytics: analytics,
                openPositions: openPositions
            };
        });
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
        //       customer: job.customer,
        //       employmentType: job.employmentType || null,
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
        (0, response_1.successResponse)(res, {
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
                customerIds: validArrayFilter(customerIds),
                countryIds: validArrayFilter(countryIds),
                skillIds: validSkillIds,
                skillLevelIds: validSkillLevelIds,
                qualificationIds: validQualificationIds,
                employmentTypeIds: validArrayFilter(employmentTypeIds),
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
                customers
            }
        }, {}, 'Jobs fetched successfully', 200);
        return;
    }
    catch (error) {
        console.error('Error fetching jobs:', error);
        (0, response_1.errorResponse)(res, error, 'Failed to fetch jobs');
        return;
    }
};
exports.fetchAllJobs = fetchAllJobs;
// Helper function to validate array filters
function validArrayFilter(arr) {
    return Array.isArray(arr) ? arr.filter(v => v && typeof v === 'string') : [];
}
// FETCH JOB BY ID
const getJobById = async (req, res) => {
    try {
        const jobId = req.params.id;
        // Basic validation
        if (!jobId || typeof jobId !== 'string') {
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid Job ID provided', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const job = await db_1.prisma.job.findUnique({
            where: { id: jobId },
            include: {
                jobRole: {
                    include: {
                        assessmentMapping: true
                    }
                },
                country: true,
                jobType: true,
                customer: true,
                employmentType: true,
                seniorityLevel: true,
                department: true,
                domain: true,
                currentStatus: {
                    include: {
                        createdBy: {
                            select: {
                                id: true,
                                name: true,
                                email: true
                            }
                        },
                        updatedBy: {
                            select: {
                                id: true,
                                name: true,
                                email: true
                            }
                        }
                    }
                },
                jobSkills: {
                    where: { isActive: true },
                    include: {
                        skill: true,
                        skillLevel: true
                    }
                },
                jobDetails: {
                    include: {
                        jobDetailQualifications: {
                            where: { isActive: true },
                            include: {
                                qualification: true
                            }
                        },
                        jobDetailBenefitsPerks: {
                            where: { isActive: true },
                            include: {
                                benefitsPerks: true
                            }
                        }
                    }
                },
                jobStatuses: {
                    where: { isActive: true },
                    include: {
                        createdBy: {
                            select: {
                                id: true,
                                name: true,
                                email: true
                            }
                        },
                        updatedBy: {
                            select: {
                                id: true,
                                name: true,
                                email: true
                            }
                        }
                    },
                    orderBy: {
                        createdAt: 'desc'
                    },
                    take: 10 // Limit to last 10 status changes
                },
                jobProjects: {
                    select: {
                        project: {
                            select: {
                                id: true,
                                name: true
                            }
                        }
                    }
                }
            }
        });
        if (!job) {
            (0, response_1.errorResponse)(res, {}, {}, 'Job not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        (0, response_1.successResponse)(res, job, {}, "Fetched!", statusCodes_1.HTTP_STATUS.OK);
        return;
    }
    catch (error) {
        console.error("Error in getJobById:", error);
        (0, response_1.errorResponse)(res, {}, error, 'Something Went Wrong!', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.getJobById = getJobById;
// UPDATE JOB
const updateJob = async (req, res) => {
    const jobId = req.params.id;
    const { jobRoleId, jobTypeId, customerId, countryId, isTestRequired, skills, description, descriptionUrl, jobSummary, employmentTypeId, jobDetails, seniorityLevelId, totalPositions, departmentId, domainId, keyResp, projectIds, } = req.body;
    if (!jobId) {
        (0, response_1.errorResponse)(res, {}, {}, 'Job ID is required', 400);
        return;
    }
    try {
        const job = await db_1.prisma.job.findUnique({
            where: { id: jobId },
            include: {
                currentStatus: {
                    select: {
                        status: true
                    }
                }
            }
        });
        if (!job) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.JOB_MESSAGES.JOB_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Check if job can be updated (only DRAFT or REOPEN status allowed)
        // const currentStatus = job.currentStatus?.status as JobStatusValue | undefined;
        // if (currentStatus !== 'DRAFT' && currentStatus !== 'REOPEN') {
        //   errorResponse(res, {}, {}, `Job cannot be updated. Current status is ${currentStatus}. Only jobs with DRAFT or REOPEN status can be updated.`, HTTP_STATUS.BAD_REQUEST);
        //   return;
        // }
        // Validate JobRole ID
        if (jobRoleId) {
            const jobRoleExists = await db_1.prisma.jobRole.findUnique({
                where: { id: jobRoleId }
            });
            if (!jobRoleExists) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid jobRoleId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate JobType ID
        if (jobTypeId) {
            const jobTypeExists = await db_1.prisma.jobType.findUnique({
                where: { id: jobTypeId }
            });
            if (!jobTypeExists) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid jobTypeId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate Country ID
        if (countryId) {
            const countryExists = await db_1.prisma.country.findUnique({
                where: { id: countryId }
            });
            if (!countryExists) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid countryId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate Project ID
        if (customerId) {
            const customerExists = await db_1.prisma.customer.findUnique({
                where: { id: customerId }
            });
            if (!customerExists) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid customerId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate Employment Type ID
        if (employmentTypeId) {
            const employmentTypeExists = await db_1.prisma.employmentType.findUnique({
                where: { id: employmentTypeId },
            });
            if (!employmentTypeExists) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid employmentTypeId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate Seniority Level ID
        if (seniorityLevelId) {
            const seniorityLevelExists = await db_1.prisma.seniorityLevel.findUnique({
                where: { id: seniorityLevelId },
            });
            if (!seniorityLevelExists) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid seniorityLevelId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate Total Positions
        if (totalPositions) {
            if (typeof totalPositions !== 'number') {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid totalPositions', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate Department ID
        if (departmentId) {
            const departmentExists = await db_1.prisma.department.findUnique({
                where: { id: departmentId },
            });
            if (!departmentExists) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid departmentId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate Domain ID
        if (domainId) {
            const domainExists = await db_1.prisma.domain.findUnique({
                where: { id: domainId },
            });
            if (!domainExists) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid domainId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Update Job Details
        if (jobDetails) {
            const { minSalary, maxSalary, minQualificationIds = [], benefitsPerksIds = [], } = jobDetails;
            // Validate benefitsPerksIds if provided
            if (Array.isArray(benefitsPerksIds)) {
                for (const benefitsPerksId of benefitsPerksIds) {
                    const benefitsPerks = await db_1.prisma.benefitsPerks.findUnique({
                        where: { id: benefitsPerksId }
                    });
                    if (!benefitsPerks) {
                        (0, response_1.errorResponse)(res, {}, {}, `BenefitsPerks with id ${benefitsPerksId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                        return;
                    }
                }
            }
            // Check if JobDetail exists
            const existingDetail = await db_1.prisma.jobDetail.findUnique({
                where: { jobId },
                select: { id: true },
            });
            if (existingDetail) {
                // Delete existing qualifications mapping
                if (minQualificationIds.length > 0) {
                    await db_1.prisma.jobDetailQualification.deleteMany({
                        where: { jobDetailId: existingDetail.id },
                    });
                }
                // Create new qualifications mapping
                const qualificationsData = minQualificationIds.map((qualificationId) => ({
                    qualificationId,
                }));
                // Update JobDetail
                await db_1.prisma.jobDetail.update({
                    where: { id: existingDetail?.id },
                    data: {
                        minSalary,
                        maxSalary,
                        jobDetailQualifications: {
                            createMany: { data: qualificationsData },
                        },
                    },
                });
            }
            else {
                // Create new JobDetail with qualifications
                await db_1.prisma.jobDetail.create({
                    data: {
                        jobId,
                        minSalary,
                        maxSalary,
                        jobDetailQualifications: {
                            createMany: {
                                data: minQualificationIds.map((qualificationId) => ({
                                    qualificationId,
                                })),
                            },
                        },
                    },
                });
            }
            // Handle benefits perks - update many-to-many relationships
            if (benefitsPerksIds !== undefined && existingDetail) {
                // Delete existing benefits perks relationships
                await db_1.prisma.jobDetailBenefitsPerks.deleteMany({
                    where: { jobDetailId: existingDetail.id }
                });
                // Create new benefits perks relationships if any are provided
                if (benefitsPerksIds.length > 0) {
                    const benefitsPerksData = benefitsPerksIds.map((benefitsPerksId) => ({
                        jobDetailId: existingDetail.id,
                        benefitsPerksId,
                    }));
                    await db_1.prisma.jobDetailBenefitsPerks.createMany({ data: benefitsPerksData });
                }
            }
        }
        // Prepare dynamic update payload
        const updateData = {};
        if (description !== undefined)
            updateData.description = description;
        if (descriptionUrl !== undefined)
            updateData.descriptionUrl = descriptionUrl;
        if (jobSummary !== undefined)
            updateData.jobSummary = jobSummary;
        if (employmentTypeId !== undefined)
            updateData.employmentTypeId = employmentTypeId;
        if (jobRoleId !== undefined)
            updateData.jobRoleId = jobRoleId;
        if (jobTypeId !== undefined)
            updateData.jobTypeId = jobTypeId;
        if (countryId !== undefined)
            updateData.countryId = countryId;
        if (customerId !== undefined)
            updateData.customerId = customerId;
        if (isTestRequired !== undefined)
            updateData.isTestRequired = isTestRequired;
        if (seniorityLevelId !== undefined)
            updateData.seniorityLevelId = seniorityLevelId;
        if (totalPositions !== undefined)
            updateData.totalPositions = totalPositions;
        if (departmentId !== undefined)
            updateData.departmentId = departmentId;
        if (domainId !== undefined)
            updateData.domainId = domainId;
        if (keyResp !== undefined)
            updateData.keyResp = keyResp;
        // Update jobSkills if skills are provided
        if (Array.isArray(skills)) {
            // Validate each skill object has skillId, levelId, and type
            for (const skill of skills) {
                const { skillId, skillLevelId, type } = skill;
                if (!skillId || !skillLevelId || !type) {
                    throw new Error('Each skill must have skillId, skillLevelId, and type');
                }
                // Validate skillId exists
                const skillExists = await db_1.prisma.skill.findUnique({ where: { id: skillId } });
                if (!skillExists) {
                    throw new Error(`Skill with id ${skillId} does not exist`);
                }
                // Validate skillLevelId exists
                const levelExists = await db_1.prisma.skillLevel.findUnique({ where: { id: skillLevelId } });
                if (!levelExists) {
                    throw new Error(`SkillLevel with id ${skillLevelId} does not exist`);
                }
                // Convert type to uppercase and validate
                const upperType = type.toUpperCase();
                if (!['PRIMARY', 'SECONDARY'].includes(upperType)) {
                    throw new Error(`Invalid skill type: ${type}`);
                }
                // Update the skill object with uppercase type
                skill.type = upperType;
            }
            // Remove existing jobSkill entries for this job
            await db_1.prisma.jobSkill.deleteMany({ where: { jobId } });
            // Create new entries
            const skillsData = skills.map((skill) => ({
                jobId,
                skillId: skill.skillId,
                skillLevelId: skill.skillLevelId,
                type: skill.type,
            }));
            await db_1.prisma.jobSkill.createMany({ data: skillsData });
        }
        // Update job
        const updatedJob = await db_1.prisma.job.update({
            where: { id: jobId },
            data: updateData,
            include: {
                jobSkills: true,
                jobRole: true,
                jobType: true,
                country: true,
                customer: true,
                currentStatus: true,
                seniorityLevel: true,
                department: true,
                domain: true,
                jobDetails: {
                    include: {
                        jobDetailQualifications: {
                            include: {
                                qualification: true
                            }
                        },
                        jobDetailBenefitsPerks: {
                            include: {
                                benefitsPerks: true
                            }
                        }
                    }
                },
                jobProjects: {
                    select: {
                        project: {
                            select: {
                                id: true,
                                name: true
                            }
                        }
                    }
                }
            },
        });
        // Update jobProjects if provided
        if (projectIds !== undefined) {
            // Delete existing jobProjects
            await db_1.prisma.jobProject.deleteMany({
                where: { jobId: jobId }
            });
            // Create new jobProjects if projectIds array is not empty
            if (Array.isArray(projectIds) && projectIds.length > 0) {
                const projectData = projectIds.map((projectId) => ({
                    jobId: jobId,
                    projectId: projectId,
                }));
                await db_1.prisma.jobProject.createMany({ data: projectData });
            }
        }
        (0, response_1.successResponse)(res, updatedJob, {}, 'Job updated successfully', statusCodes_1.HTTP_STATUS.OK);
        return;
    }
    catch (error) {
        console.error(error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to update job', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.updateJob = updateJob;
// UPDATE JOB STATUS
const updateJobStatus = async (req, res) => {
    try {
        const jobId = req.params.id;
        const { status, notes } = req.body;
        const userId = req.user?.id;
        if (!jobId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Job ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!status) {
            (0, response_1.errorResponse)(res, {}, {}, 'Status is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!userId) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Validate status enum
        const validStatuses = ['DRAFT', 'OPEN', 'CLOSED', 'REOPEN'];
        if (!validStatuses.includes(status)) {
            (0, response_1.errorResponse)(res, {}, {}, `Invalid status. Valid statuses are: ${validStatuses.join(', ')}`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Check if job exists and get current status
        const job = await db_1.prisma.job.findUnique({
            where: { id: jobId },
            include: {
                currentStatus: {
                    select: {
                        status: true
                    }
                }
            }
        });
        if (!job) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.JOB_MESSAGES.JOB_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        const currentStatus = job.currentStatus?.status;
        // Check if status is actually changing
        if (currentStatus === status) {
            (0, response_1.errorResponse)(res, {}, {}, `Job is already in ${status} status`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Create new status record
        const newJobStatus = await db_1.prisma.jobStatus.create({
            data: {
                status: status,
                jobId: job.id,
                createdById: userId,
                updatedById: userId,
                isActive: true,
            },
        });
        // Update job with new currentStatusId
        const updatedJob = await db_1.prisma.job.update({
            where: { id: jobId },
            data: {
                currentStatusId: newJobStatus.id,
            },
            include: {
                currentStatus: {
                    select: {
                        id: true,
                        status: true,
                        createdAt: true,
                        createdBy: {
                            select: {
                                id: true,
                                name: true,
                                email: true,
                            }
                        }
                    }
                }
            }
        });
        (0, response_1.successResponse)(res, {
            jobId: updatedJob.id,
            previousStatus: currentStatus,
            newStatus: status,
            statusHistory: updatedJob.currentStatus,
            message: `Job status updated from ${currentStatus} to ${status}`
        }, {}, 'Job status updated successfully', statusCodes_1.HTTP_STATUS.OK);
        return;
    }
    catch (error) {
        console.error('Error updating job status:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to update job status', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.updateJobStatus = updateJobStatus;
// Enhanced API: Create Job and Generate JD
const createJobWithJD = async (req, res) => {
    try {
        const { jobRoleId, jobTypeId, customerId, countryId, isTestRequired = true, description, descriptionUrl, jobSummary, employmentTypeId, skills, jobDetails, generateJD = true, // New parameter to control JD generation
        jdTemplate = 'ai', // Template type for JD generation
        seniorityLevelId, totalPositions, departmentId, projectIds = [], domainId, keyResp, } = req.body;
        // Validate mandatory fields
        if (!jobRoleId || !jobTypeId || !customerId || !countryId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Missing Required Fields: jobRoleId, jobTypeId, customerId, countryId are mandatory', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const userId = req.user?.id;
        if (!userId) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Validate mandatory foreign keys exist
        const [jobRole, jobType, customer, country] = await Promise.all([
            db_1.prisma.jobRole.findUnique({ where: { id: jobRoleId } }),
            db_1.prisma.jobType.findUnique({ where: { id: jobTypeId } }),
            db_1.prisma.customer.findUnique({ where: { id: customerId } }),
            db_1.prisma.country.findUnique({ where: { id: countryId } }),
        ]);
        if (!jobRole) {
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid jobRoleId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!jobType) {
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid jobTypeId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!customer) {
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid customerId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!country) {
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid countryId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Validate optional foreign keys if provided
        if (employmentTypeId) {
            const employmentType = await db_1.prisma.employmentType.findUnique({
                where: { id: employmentTypeId }
            });
            if (!employmentType) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid employmentTypeId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (seniorityLevelId) {
            const seniorityLevel = await db_1.prisma.seniorityLevel.findUnique({
                where: { id: seniorityLevelId }
            });
            if (!seniorityLevel) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid seniorityLevelId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (totalPositions) {
            if (typeof totalPositions !== 'number') {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid totalPositions', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (departmentId) {
            const department = await db_1.prisma.department.findUnique({
                where: { id: departmentId }
            });
            if (!department) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid departmentId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (domainId) {
            const domain = await db_1.prisma.domain.findUnique({
                where: { id: domainId }
            });
            if (!domain) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid domainId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate skills if provided
        if (Array.isArray(skills)) {
            for (const skill of skills) {
                const { skillId, skillLevelId, type } = skill;
                if (!skillId || !skillLevelId || !type) {
                    (0, response_1.errorResponse)(res, {}, {}, 'Each skill must have skillId, skillLevelId, and type', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                // Validate skillId exists
                const skillExists = await db_1.prisma.skill.findUnique({ where: { id: skillId } });
                if (!skillExists) {
                    (0, response_1.errorResponse)(res, {}, {}, `Skill with id ${skillId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                // Validate skillLevelId exists
                const levelExists = await db_1.prisma.skillLevel.findUnique({ where: { id: skillLevelId } });
                if (!levelExists) {
                    (0, response_1.errorResponse)(res, {}, {}, `SkillLevel with id ${skillLevelId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                // Validate type is valid SkillType enum
                if (!['PRIMARY', 'SECONDARY'].includes(type)) {
                    (0, response_1.errorResponse)(res, {}, {}, `Invalid skill type: ${type}`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
            }
        }
        // Validate jobDetails if provided
        if (jobDetails) {
            const { minQualificationIds = [], benefitsPerksIds = [] } = jobDetails;
            if (Array.isArray(minQualificationIds)) {
                for (const qualificationId of minQualificationIds) {
                    const qualification = await db_1.prisma.qualification.findUnique({
                        where: { id: qualificationId }
                    });
                    if (!qualification) {
                        (0, response_1.errorResponse)(res, {}, {}, `Qualification with id ${qualificationId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                        return;
                    }
                }
            }
            if (Array.isArray(benefitsPerksIds)) {
                for (const benefitsPerksId of benefitsPerksIds) {
                    const benefitsPerks = await db_1.prisma.benefitsPerks.findUnique({
                        where: { id: benefitsPerksId }
                    });
                    if (!benefitsPerks) {
                        (0, response_1.errorResponse)(res, {}, {}, `BenefitsPerks with id ${benefitsPerksId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                        return;
                    }
                }
            }
        }
        // Step 1: Generate next job ID
        const nextJobId = await generateNextJobId();
        // Step 2: Create the job with all provided data
        const jobData = {
            jobId: nextJobId,
            jobRoleId,
            jobTypeId,
            customerId,
            countryId,
            isTestRequired: typeof isTestRequired === 'boolean' ? isTestRequired : true,
            isActive: true,
        };
        // Add optional fields if provided
        if (description !== undefined)
            jobData.description = description;
        if (descriptionUrl !== undefined)
            jobData.descriptionUrl = descriptionUrl;
        if (jobSummary !== undefined)
            jobData.jobSummary = jobSummary;
        if (employmentTypeId !== undefined)
            jobData.employmentTypeId = employmentTypeId;
        if (seniorityLevelId !== undefined)
            jobData.seniorityLevelId = seniorityLevelId;
        if (totalPositions !== undefined)
            jobData.totalPositions = totalPositions;
        if (departmentId !== undefined)
            jobData.departmentId = departmentId;
        if (domainId !== undefined)
            jobData.domainId = domainId;
        if (keyResp !== undefined)
            jobData.keyResp = keyResp;
        const job = await db_1.prisma.job.create({
            data: jobData,
        });
        // Step 3: Create JobStatus entry with "DRAFT"
        const jobStatus = await db_1.prisma.jobStatus.create({
            data: {
                status: client_1.JobStatusValue.DRAFT,
                jobId: job.id,
                createdById: userId,
                updatedById: userId,
                isActive: true,
            },
        });
        // Step 4: Update job with currentStatusId
        const updatedJob = await db_1.prisma.job.update({
            where: { id: job.id },
            data: {
                currentStatusId: jobStatus.id,
            },
        });
        // Step 5: Create jobSkills if provided
        if (Array.isArray(skills) && skills.length > 0) {
            const skillsData = skills.map((skill) => ({
                jobId: job.id,
                skillId: skill.skillId,
                skillLevelId: skill.skillLevelId,
                type: skill.type,
            }));
            await db_1.prisma.jobSkill.createMany({ data: skillsData });
        }
        // Step 5.5: Create jobProjects if provided
        if (Array.isArray(projectIds) && projectIds.length > 0) {
            const projectData = projectIds.map((projectId) => ({
                jobId: job.id,
                projectId: projectId,
            }));
            await db_1.prisma.jobProject.createMany({ data: projectData });
        }
        // Step 6: Create jobDetails if provided
        if (jobDetails) {
            const { minSalary, maxSalary, minQualificationIds = [], benefitsPerksIds = [] } = jobDetails;
            const jobDetailData = {
                jobId: job.id,
                isActive: true,
            };
            if (minSalary !== undefined)
                jobDetailData.minSalary = minSalary;
            if (maxSalary !== undefined)
                jobDetailData.maxSalary = maxSalary;
            const jobDetail = await db_1.prisma.jobDetail.create({
                data: jobDetailData,
            });
            // Create qualifications mapping if provided
            if (minQualificationIds.length > 0) {
                const qualificationsData = minQualificationIds.map((qualificationId) => ({
                    jobDetailId: jobDetail.id,
                    qualificationId,
                }));
                await db_1.prisma.jobDetailQualification.createMany({ data: qualificationsData });
            }
            // Handle benefits perks - create many-to-many relationships
            if (benefitsPerksIds && benefitsPerksIds.length > 0) {
                // Create JobDetailBenefitsPerks junction records
                const benefitsPerksData = benefitsPerksIds.map((benefitsPerksId) => ({
                    jobDetailId: jobDetail.id,
                    benefitsPerksId: benefitsPerksId,
                }));
                await db_1.prisma.jobDetailBenefitsPerks.createMany({ data: benefitsPerksData });
            }
        }
        // Step 7: Generate JD if requested
        let jdUrl = null;
        let aiJobDescription = null;
        if (generateJD) {
            try {
                // Import required services dynamically to avoid circular dependencies
                const { uploadToS3 } = await Promise.resolve().then(() => __importStar(require('../../../services/S3UploadService')));
                const path = await Promise.resolve().then(() => __importStar(require('path')));
                let pdfBuffer;
                let fileName;
                if (jdTemplate === 'ai') {
                    // Use AI service and AI template
                    const aiService = await Promise.resolve().then(() => __importStar(require('../../../services/aiService')));
                    const { generateAiPdfFromTemplate } = await Promise.resolve().then(() => __importStar(require('../../../services/pdfGeneratorService')));
                    // Fetch job with all necessary relations for AI generation
                    const jobForAI = await db_1.prisma.job.findUnique({
                        where: { id: job.id },
                        include: {
                            jobRole: {
                                include: {
                                    assessmentMapping: true
                                }
                            },
                            country: true,
                            jobType: true,
                            customer: true,
                            employmentType: true,
                            jobSkills: {
                                where: { isActive: true },
                                include: {
                                    skill: true,
                                    skillLevel: true
                                }
                            },
                            jobDetails: {
                                include: {
                                    jobDetailQualifications: {
                                        where: { isActive: true },
                                        include: {
                                            qualification: true
                                        }
                                    }
                                }
                            }
                        },
                    });
                    if (jobForAI) {
                        try {
                            // Generate AI job description
                            aiJobDescription = await aiService.default.generateJobDescription(jobForAI);
                            // Generate the PDF from AI template
                            const htmlTemplatePath = path.join(__dirname, '../../../templates/JD-template-ai.html');
                            pdfBuffer = await generateAiPdfFromTemplate(htmlTemplatePath, job.id, aiJobDescription);
                            fileName = `Vrize-JD-${jobRole.name.replace(/\s+/g, '-')}-${nextJobId}.pdf`;
                        }
                        catch (aiError) {
                            console.error('AI generation error:', aiError);
                            // Fallback to basic template if AI fails
                            const { generatePdfFromTemplate } = await Promise.resolve().then(() => __importStar(require('../../../services/pdfGeneratorService')));
                            const htmlTemplatePath = path.join(__dirname, '../../../templates/JD-template-basic.html');
                            pdfBuffer = await generatePdfFromTemplate(htmlTemplatePath, job.id);
                            fileName = `Vrize-JD-${jobRole.name.replace(/\s+/g, '-')}-${nextJobId}.pdf`;
                        }
                    }
                }
                else {
                    // Use basic template
                    const { generatePdfFromTemplate } = await Promise.resolve().then(() => __importStar(require('../../../services/pdfGeneratorService')));
                    const htmlTemplatePath = path.join(__dirname, '../../../templates/JD-template-basic.html');
                    pdfBuffer = await generatePdfFromTemplate(htmlTemplatePath, job.id);
                    fileName = `Vrize-JD-${jobRole.name.replace(/\s+/g, '-')}-${nextJobId}.pdf`;
                }
                if (pdfBuffer) {
                    // Upload the PDF to S3
                    const year = new Date().getFullYear();
                    const { url } = await uploadToS3({
                        buffer: pdfBuffer,
                        keyPrefix: `job-descriptions/${year}/${job.id}/`,
                        fileName,
                    });
                    jdUrl = url;
                    // Update job with JD URL
                    await db_1.prisma.job.update({
                        where: { id: job.id },
                        data: {
                            descriptionUrl: url,
                        },
                    });
                }
                // Job remains in DRAFT status after JD generation
                // No need to change status - it stays in DRAFT
            }
            catch (jdError) {
                console.error('JD generation error:', jdError);
                // Continue with job creation even if JD generation fails
                // The job will remain in DRAFT status
            }
        }
        // Step 8: Fetch complete job with all relations
        const completeJob = await db_1.prisma.job.findUnique({
            where: { id: job.id },
            include: {
                jobRole: true,
                country: true,
                jobType: true,
                customer: true,
                employmentType: true,
                currentStatus: true,
                seniorityLevel: true,
                department: true,
                domain: true,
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
                        },
                        jobDetailBenefitsPerks: {
                            include: {
                                benefitsPerks: true
                            }
                        }
                    }
                },
                jobProjects: {
                    select: {
                        project: {
                            select: {
                                id: true,
                                name: true
                            }
                        }
                    }
                }
            },
        });
        (0, response_1.successResponse)(res, {
            job: completeJob,
            jdGenerated: generateJD,
            jdUrl: jdUrl,
            aiJobDescription: aiJobDescription,
            message: generateJD && jdUrl ? 'Job created and JD generated successfully' : 'Job created successfully (JD generation skipped)'
        }, {}, 'Job created successfully', statusCodes_1.HTTP_STATUS.CREATED);
    }
    catch (error) {
        console.error(error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to create job', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.createJobWithJD = createJobWithJD;
// UPDATE JOB WITH JD GENERATION
const updateJobWithJD = async (req, res) => {
    try {
        const jobId = req.params.id;
        const { jobRoleId, jobTypeId, customerId, countryId, isTestRequired, description, descriptionUrl, jobSummary, employmentTypeId, skills, jobDetails, generateJD = true, // New parameter to control JD generation
        jdTemplate = 'ai', // Template type for JD generation
        seniorityLevelId, totalPositions, departmentId, domainId, keyResp, projectIds, } = req.body;
        // Validate job ID
        if (!jobId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Job ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const userId = req.user?.id;
        if (!userId) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check if job exists and get current status
        const existingJob = await db_1.prisma.job.findUnique({
            where: { id: jobId },
            include: {
                currentStatus: {
                    select: {
                        status: true
                    }
                }
            }
        });
        if (!existingJob) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.JOB_MESSAGES.JOB_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Check if job can be updated (only DRAFT or REOPEN status allowed)
        const currentStatus = existingJob.currentStatus?.status;
        if (currentStatus !== 'DRAFT' && currentStatus !== 'REOPEN') {
            (0, response_1.errorResponse)(res, {}, {}, `Job cannot be updated. Current status is ${currentStatus}. Only jobs with DRAFT or REOPEN status can be updated.`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Validate mandatory foreign keys if provided
        if (jobRoleId) {
            const jobRole = await db_1.prisma.jobRole.findUnique({ where: { id: jobRoleId } });
            if (!jobRole) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid jobRoleId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (jobTypeId) {
            const jobType = await db_1.prisma.jobType.findUnique({ where: { id: jobTypeId } });
            if (!jobType) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid jobTypeId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (customerId) {
            const customer = await db_1.prisma.customer.findUnique({ where: { id: customerId } });
            if (!customer) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid customerId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (countryId) {
            const country = await db_1.prisma.country.findUnique({ where: { id: countryId } });
            if (!country) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid countryId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate optional foreign keys if provided
        if (employmentTypeId && employmentTypeId.trim() !== '') {
            const employmentType = await db_1.prisma.employmentType.findUnique({ where: { id: employmentTypeId } });
            if (!employmentType) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid employmentTypeId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (seniorityLevelId && seniorityLevelId.trim() !== '') {
            const seniorityLevel = await db_1.prisma.seniorityLevel.findUnique({ where: { id: seniorityLevelId } });
            if (!seniorityLevel) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid seniorityLevelId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (departmentId && departmentId.trim() !== '') {
            const department = await db_1.prisma.department.findUnique({ where: { id: departmentId } });
            if (!department) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid departmentId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        if (domainId && domainId.trim() !== '') {
            const domain = await db_1.prisma.domain.findUnique({ where: { id: domainId } });
            if (!domain) {
                (0, response_1.errorResponse)(res, {}, {}, 'Invalid domainId', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate skills if provided
        if (Array.isArray(skills)) {
            for (const skill of skills) {
                const { skillId, skillLevelId, type } = skill;
                if (!skillId || !skillLevelId || !type) {
                    (0, response_1.errorResponse)(res, {}, {}, 'Each skill must have skillId, skillLevelId, and type', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                const skillExists = await db_1.prisma.skill.findUnique({ where: { id: skillId } });
                if (!skillExists) {
                    (0, response_1.errorResponse)(res, {}, {}, `Skill with id ${skillId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                const levelExists = await db_1.prisma.skillLevel.findUnique({ where: { id: skillLevelId } });
                if (!levelExists) {
                    (0, response_1.errorResponse)(res, {}, {}, `SkillLevel with id ${skillLevelId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                // Convert type to uppercase for validation
                const upperType = type.toUpperCase();
                if (!['PRIMARY', 'SECONDARY'].includes(upperType)) {
                    (0, response_1.errorResponse)(res, {}, {}, `Invalid skill type: ${type}`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                // Update the skill object with uppercase type
                skill.type = upperType;
            }
        }
        // Validate jobDetails if provided
        if (jobDetails) {
            const { minQualificationIds = [], benefitsPerksIds = [] } = jobDetails;
            if (Array.isArray(minQualificationIds)) {
                for (const qualificationId of minQualificationIds) {
                    const qualification = await db_1.prisma.qualification.findUnique({ where: { id: qualificationId } });
                    if (!qualification) {
                        (0, response_1.errorResponse)(res, {}, {}, `Qualification with id ${qualificationId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                        return;
                    }
                }
            }
            if (Array.isArray(benefitsPerksIds)) {
                for (const benefitsPerksId of benefitsPerksIds) {
                    const benefitsPerks = await db_1.prisma.benefitsPerks.findUnique({
                        where: { id: benefitsPerksId }
                    });
                    if (!benefitsPerks) {
                        (0, response_1.errorResponse)(res, {}, {}, `BenefitsPerks with id ${benefitsPerksId} does not exist`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                        return;
                    }
                }
            }
        }
        // Prepare dynamic update payload
        const updateData = {};
        if (description !== undefined)
            updateData.description = description;
        if (descriptionUrl !== undefined)
            updateData.descriptionUrl = descriptionUrl;
        if (jobSummary !== undefined)
            updateData.jobSummary = jobSummary;
        if (employmentTypeId !== undefined)
            updateData.employmentTypeId = employmentTypeId;
        if (jobRoleId !== undefined)
            updateData.jobRoleId = jobRoleId;
        if (jobTypeId !== undefined)
            updateData.jobTypeId = jobTypeId;
        if (countryId !== undefined)
            updateData.countryId = countryId;
        if (customerId !== undefined)
            updateData.customerId = customerId;
        if (isTestRequired !== undefined)
            updateData.isTestRequired = isTestRequired;
        if (seniorityLevelId !== undefined)
            updateData.seniorityLevelId = seniorityLevelId;
        if (totalPositions !== undefined)
            updateData.totalPositions = totalPositions;
        if (departmentId !== undefined)
            updateData.departmentId = departmentId;
        if (domainId !== undefined)
            updateData.domainId = domainId;
        if (keyResp !== undefined)
            updateData.keyResp = keyResp;
        // Update jobSkills if skills are provided
        if (Array.isArray(skills)) {
            // Remove existing jobSkill entries for this job
            await db_1.prisma.jobSkill.deleteMany({ where: { jobId } });
            // Create new entries
            const skillsData = skills.map((skill) => ({
                jobId,
                skillId: skill.skillId,
                skillLevelId: skill.skillLevelId,
                type: skill.type,
            }));
            await db_1.prisma.jobSkill.createMany({ data: skillsData });
        }
        // Update Job Details if provided
        if (jobDetails) {
            const { minSalary, maxSalary, minQualificationIds = [], benefitsPerksIds = [], } = jobDetails;
            // Check if JobDetail exists
            const existingDetail = await db_1.prisma.jobDetail.findUnique({
                where: { jobId },
                select: { id: true },
            });
            if (existingDetail) {
                // Delete existing qualifications mapping
                if (minQualificationIds.length > 0) {
                    await db_1.prisma.jobDetailQualification.deleteMany({
                        where: { jobDetailId: existingDetail.id },
                    });
                }
                // Create new qualifications mapping
                const qualificationsData = minQualificationIds.map((qualificationId) => ({
                    qualificationId,
                }));
                // Update JobDetail
                await db_1.prisma.jobDetail.update({
                    where: { id: existingDetail.id },
                    data: {
                        minSalary,
                        maxSalary,
                        jobDetailQualifications: {
                            createMany: { data: qualificationsData },
                        },
                    },
                });
            }
            else {
                // Create new JobDetail with qualifications
                await db_1.prisma.jobDetail.create({
                    data: {
                        jobId,
                        minSalary,
                        maxSalary,
                        jobDetailQualifications: {
                            createMany: {
                                data: minQualificationIds.map((qualificationId) => ({
                                    qualificationId,
                                })),
                            },
                        },
                    },
                });
            }
            // Handle benefits perks - update many-to-many relationships
            if (benefitsPerksIds !== undefined) {
                // Get the jobDetail ID
                const jobDetail = await db_1.prisma.jobDetail.findUnique({
                    where: { jobId },
                    select: { id: true }
                });
                if (jobDetail) {
                    // Delete existing benefits perks relationships
                    await db_1.prisma.jobDetailBenefitsPerks.deleteMany({
                        where: { jobDetailId: jobDetail.id }
                    });
                    // Create new benefits perks relationships if any are provided
                    if (benefitsPerksIds.length > 0) {
                        const benefitsPerksData = benefitsPerksIds.map((benefitsPerksId) => ({
                            jobDetailId: jobDetail.id,
                            benefitsPerksId: benefitsPerksId,
                        }));
                        await db_1.prisma.jobDetailBenefitsPerks.createMany({ data: benefitsPerksData });
                    }
                }
            }
        }
        // Update job
        const updatedJob = await db_1.prisma.job.update({
            where: { id: jobId },
            data: updateData,
        });
        // Update jobProjects if provided
        if (projectIds !== undefined) {
            // Delete existing jobProjects
            await db_1.prisma.jobProject.deleteMany({
                where: { jobId: jobId }
            });
            // Create new jobProjects if projectIds array is not empty
            if (Array.isArray(projectIds) && projectIds.length > 0) {
                const projectData = projectIds.map((projectId) => ({
                    jobId: jobId,
                    projectId: projectId,
                }));
                await db_1.prisma.jobProject.createMany({ data: projectData });
            }
        }
        // Generate JD if requested
        let jdUrl = null;
        let aiJobDescription = null;
        if (generateJD) {
            try {
                // Import required services dynamically to avoid circular dependencies
                const { uploadToS3 } = await Promise.resolve().then(() => __importStar(require('../../../services/S3UploadService')));
                const path = await Promise.resolve().then(() => __importStar(require('path')));
                // Get job role name for filename
                const jobRole = await db_1.prisma.jobRole.findUnique({
                    where: { id: updatedJob.jobRoleId },
                    select: { name: true }
                });
                let pdfBuffer;
                let fileName;
                if (jdTemplate === 'ai') {
                    // Use AI service and AI template
                    const aiService = await Promise.resolve().then(() => __importStar(require('../../../services/aiService')));
                    const { generateAiPdfFromTemplate } = await Promise.resolve().then(() => __importStar(require('../../../services/pdfGeneratorService')));
                    // Fetch job with all necessary relations for AI generation
                    const jobForAI = await db_1.prisma.job.findUnique({
                        where: { id: jobId },
                        include: {
                            jobRole: {
                                include: {
                                    assessmentMapping: true
                                }
                            },
                            country: true,
                            jobType: true,
                            customer: true,
                            employmentType: true,
                            jobSkills: {
                                where: { isActive: true },
                                include: {
                                    skill: true,
                                    skillLevel: true
                                }
                            },
                            jobDetails: {
                                include: {
                                    jobDetailQualifications: {
                                        where: { isActive: true },
                                        include: {
                                            qualification: true
                                        }
                                    }
                                }
                            }
                        },
                    });
                    if (jobForAI) {
                        try {
                            // Generate AI job description
                            aiJobDescription = await aiService.default.generateJobDescription(jobForAI);
                            // Generate the PDF from AI template
                            const htmlTemplatePath = path.join(__dirname, '../../../templates/JD-template-ai.html');
                            pdfBuffer = await generateAiPdfFromTemplate(htmlTemplatePath, jobId, aiJobDescription);
                            fileName = `Vrize-JD-${jobRole?.name?.replace(/\s+/g, '-')}-${updatedJob.jobId}.pdf`;
                        }
                        catch (aiError) {
                            console.error('AI generation error:', aiError);
                            // Fallback to basic template if AI fails
                            const { generatePdfFromTemplate } = await Promise.resolve().then(() => __importStar(require('../../../services/pdfGeneratorService')));
                            const htmlTemplatePath = path.join(__dirname, '../../../templates/JD-template-basic.html');
                            pdfBuffer = await generatePdfFromTemplate(htmlTemplatePath, jobId);
                            fileName = `Vrize-JD-${jobRole?.name?.replace(/\s+/g, '-')}-${updatedJob.jobId}.pdf`;
                        }
                    }
                }
                else {
                    // Use basic template
                    const { generatePdfFromTemplate } = await Promise.resolve().then(() => __importStar(require('../../../services/pdfGeneratorService')));
                    const htmlTemplatePath = path.join(__dirname, '../../../templates/JD-template-basic.html');
                    pdfBuffer = await generatePdfFromTemplate(htmlTemplatePath, jobId);
                    fileName = `Vrize-JD-${jobRole?.name?.replace(/\s+/g, '-')}-${updatedJob.jobId}.pdf`;
                }
                if (pdfBuffer) {
                    // Upload the PDF to S3 (this will override any existing JD with the same filename)
                    const year = new Date().getFullYear();
                    const { url } = await uploadToS3({
                        buffer: pdfBuffer,
                        keyPrefix: `job-descriptions/${year}/${jobId}/`,
                        fileName,
                    });
                    jdUrl = url;
                    // Update job with new JD URL (overrides existing descriptionUrl)
                    await db_1.prisma.job.update({
                        where: { id: jobId },
                        data: {
                            descriptionUrl: url,
                        },
                    });
                }
            }
            catch (jdError) {
                console.error('JD generation error:', jdError);
                // Continue with job update even if JD generation fails
            }
        }
        // Fetch complete updated job with all relations
        const completeJob = await db_1.prisma.job.findUnique({
            where: { id: jobId },
            include: {
                jobRole: {
                    include: {
                        assessmentMapping: true
                    }
                },
                country: true,
                jobType: true,
                customer: true,
                employmentType: true,
                seniorityLevel: true,
                department: true,
                domain: true,
                currentStatus: {
                    include: {
                        createdBy: {
                            select: {
                                id: true,
                                name: true,
                                email: true
                            }
                        },
                        updatedBy: {
                            select: {
                                id: true,
                                name: true,
                                email: true
                            }
                        }
                    }
                },
                jobSkills: {
                    where: { isActive: true },
                    include: {
                        skill: true,
                        skillLevel: true
                    }
                },
                jobDetails: {
                    include: {
                        jobDetailQualifications: {
                            where: { isActive: true },
                            include: {
                                qualification: true
                            }
                        },
                        jobDetailBenefitsPerks: {
                            where: { isActive: true },
                            include: {
                                benefitsPerks: true
                            }
                        }
                    }
                },
                jobStatuses: {
                    where: { isActive: true },
                    include: {
                        createdBy: {
                            select: {
                                id: true,
                                name: true,
                                email: true
                            }
                        },
                        updatedBy: {
                            select: {
                                id: true,
                                name: true,
                                email: true
                            }
                        }
                    },
                    orderBy: {
                        createdAt: 'desc'
                    },
                    take: 10
                },
                jobProjects: {
                    select: {
                        project: {
                            select: {
                                id: true,
                                name: true
                            }
                        }
                    }
                }
            },
        });
        (0, response_1.successResponse)(res, {
            job: completeJob,
            jdGenerated: generateJD,
            jdUrl: jdUrl,
            aiJobDescription: aiJobDescription,
            message: generateJD && jdUrl ? 'Job updated and JD regenerated successfully' : 'Job updated successfully (JD generation skipped)'
        }, {}, 'Job updated successfully', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (error) {
        console.error('Error updating job with JD:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to update job', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.updateJobWithJD = updateJobWithJD;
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
// Generate AI Job Description
const generateAiJobDescription = async (req, res) => {
    try {
        const jobId = req.params.id;
        if (!jobId || typeof jobId !== 'string') {
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid Job ID provided', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!req.user?.id) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Fetch job with all necessary relations
        const job = await db_1.prisma.job.findUnique({
            where: { id: jobId },
            include: {
                jobRole: {
                    include: {
                        assessmentMapping: true
                    }
                },
                country: true,
                jobType: true,
                customer: true,
                employmentType: true,
                jobSkills: {
                    where: { isActive: true },
                    include: {
                        skill: true,
                        skillLevel: true
                    }
                },
                jobDetails: {
                    include: {
                        jobDetailQualifications: {
                            where: { isActive: true },
                            include: {
                                qualification: true
                            }
                        }
                    }
                }
            },
        });
        if (!job) {
            (0, response_1.errorResponse)(res, {}, {}, 'Job not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Import AI service
        const aiService = await Promise.resolve().then(() => __importStar(require('../../../services/aiService')));
        // Generate AI job description
        const aiJobDescription = await aiService.default.generateJobDescription(job);
        let jdUrl = null;
        try {
            // Import required services dynamically to avoid circular dependencies
            const { generateAiPdfFromTemplate } = await Promise.resolve().then(() => __importStar(require('../../../services/pdfGeneratorService')));
            const { uploadToS3 } = await Promise.resolve().then(() => __importStar(require('../../../services/S3UploadService')));
            const path = await Promise.resolve().then(() => __importStar(require('path')));
            // Generate the PDF from AI template
            const htmlTemplatePath = path.join(__dirname, '../../../templates/JD-template-ai.html');
            const pdfBuffer = await generateAiPdfFromTemplate(htmlTemplatePath, jobId, aiJobDescription);
            // Upload the PDF to S3
            const year = new Date().getFullYear();
            const fileName = `Vrize-AI-JD-${job.jobRole.name.replace(/\s+/g, '-')}-${job.jobId}.pdf`;
            const { url } = await uploadToS3({
                buffer: pdfBuffer,
                keyPrefix: `job-descriptions/${year}/${jobId}/ai-generated/`,
                fileName,
            });
            jdUrl = url;
            // Update job with AI-generated content and JD URL
            await db_1.prisma.job.update({
                where: { id: jobId },
                data: {
                    descriptionUrl: url,
                    jobSummary: aiJobDescription.jobSummary,
                    keyResp: aiJobDescription.keyResponsibilities,
                    description: JSON.stringify({
                        aiGenerated: true,
                        generatedAt: new Date().toISOString(),
                        ...aiJobDescription
                    }),
                },
            });
        }
        catch (pdfError) {
            console.error('AI JD PDF generation error:', pdfError);
            // Even if PDF generation fails, save the AI-generated content
            try {
                await db_1.prisma.job.update({
                    where: { id: jobId },
                    data: {
                        jobSummary: aiJobDescription.jobSummary,
                        keyResp: aiJobDescription.keyResponsibilities,
                        description: JSON.stringify({
                            aiGenerated: true,
                            generatedAt: new Date().toISOString(),
                            ...aiJobDescription
                        }),
                    },
                });
            }
            catch (dbError) {
                console.error('Failed to save AI content to database:', dbError);
            }
        }
        (0, response_1.successResponse)(res, {
            jobId: job.id,
            aiJobDescription,
            jdUrl: jdUrl,
            originalData: {
                jobSummary: job.jobSummary,
                keyResponsibilities: job.keyResp,
                description: job.description
            },
            message: jdUrl ? 'AI job description generated and PDF saved successfully' : 'AI job description generated successfully (PDF generation skipped)'
        }, {}, 'AI job description generated successfully', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (error) {
        console.error('Error in generateAiJobDescription:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to generate AI job description', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.generateAiJobDescription = generateAiJobDescription;
