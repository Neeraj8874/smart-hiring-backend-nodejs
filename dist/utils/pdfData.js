"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatAiJobDataForPdf = exports.formatJobDataForPdf = exports.getJobDescriptionJsonData = void 0;
const db_1 = require("../config/db");
const data_1 = require("../constants/data");
const getJobDescriptionJsonData = async (jobId) => {
    const job = await db_1.prisma.job.findUnique({
        where: { id: jobId },
        include: {
            jobRole: true,
            country: true,
            customer: true,
            jobType: true,
            jobSkills: {
                include: {
                    skill: true,
                    skillLevel: true,
                },
            },
            employmentType: true,
            seniorityLevel: true,
            department: true,
            domain: true,
            jobDetails: {
                include: {
                    jobDetailQualifications: {
                        include: { qualification: true },
                    },
                    jobDetailBenefitsPerks: {
                        include: {
                            benefitsPerks: true
                        }
                    }
                },
            },
        },
    });
    if (!job)
        throw new Error('Job not found');
    const jobDetail = job.jobDetails;
    // Qualification list
    const qualifications = jobDetail?.jobDetailQualifications?.map((q) => q.qualification.name) ?? [];
    const skillGroups = {
        primary: [],
        secondary: [],
    };
    for (const js of job.jobSkills) {
        const skillInfo = {
            id: js.skillId,
            name: js.skill.name,
            minExp: js.skillLevel?.minExp ?? '',
            maxExp: js.skillLevel?.maxExp ?? '',
            level: js.skillLevel?.name ?? '',
            isExpert: js.skillLevel?.name === 'EXPERT',
        };
        if (js.type === 'PRIMARY') {
            skillGroups.primary.push(skillInfo);
        }
        else {
            skillGroups.secondary.push(skillInfo);
        }
    }
    // console.log("data", job, "*****", skillGroups, "*****", qualifications)
    return {
        jobRole: job.jobRole.name,
        country: job.country.name,
        currency: job.country.currency ?? '',
        currencySymbol: job.country.currencySymbol ?? '',
        customer: job.customer?.name ?? '',
        jobType: job.jobType.name,
        employmentType: job.employmentType?.name ?? '',
        seniorityLevel: job.seniorityLevel?.name ?? '',
        department: job.department?.name ?? '',
        domain: job.domain?.name ?? '',
        benefitsPerks: job.jobDetails?.jobDetailBenefitsPerks?.map(jdbp => jdbp.benefitsPerks.name).join(', ') ?? '',
        totalPositions: job.totalPositions ?? 1,
        keyResp: job.keyResp ?? [],
        skills: skillGroups,
        additionalRequirements: {
            minSalary: jobDetail?.minSalary?.toString() ?? '',
            maxSalary: jobDetail?.maxSalary?.toString() ?? '',
            qualifications: qualifications,
        },
        staticDetails: {
            aboutUs: job.description ?? '',
            jobSummary: job.jobSummary ?? '',
        },
    };
};
exports.getJobDescriptionJsonData = getJobDescriptionJsonData;
const formatJobDataForPdf = ({ data, logoData, styleContent, }) => {
    return {
        logo: logoData,
        jobRole: data.jobRole,
        currencySymbol: data.currencySymbol,
        customer: data.customer,
        country: data.country,
        jobType: data.jobType,
        employmentType: data.employmentType ?? '',
        jobSummary: data.staticDetails.jobSummary ?? '',
        whyJoinUs: data_1.whyJoinUs,
        qualifications: data.additionalRequirements.qualifications,
        minSalary: data.additionalRequirements.minSalary ?? '',
        maxSalary: data.additionalRequirements.maxSalary ?? '',
        primarySkills: data.skills.primary.map((s) => ({
            name: s.name,
            minExp: s.minExp,
            maxExp: s.maxExp,
            level: s.level,
            isExpert: s.isExpert,
        })),
        secondarySkills: data.skills.secondary.map((s) => ({
            name: s.name,
            minExp: s.minExp,
            maxExp: s.maxExp,
            level: s.level,
            isExpert: s.isExpert,
        })),
        inlineStyles: `<style>${styleContent}</style>`,
    };
};
exports.formatJobDataForPdf = formatJobDataForPdf;
const formatAiJobDataForPdf = async (jobId, aiJobDescription, logoData, styleContent) => {
    const baseJobData = await (0, exports.getJobDescriptionJsonData)(jobId);
    return {
        logo: logoData,
        jobRole: baseJobData.jobRole,
        currencySymbol: baseJobData.currencySymbol,
        customer: baseJobData.customer,
        country: baseJobData.country,
        jobType: baseJobData.jobType,
        employmentType: baseJobData.employmentType ?? '',
        jobSummary: aiJobDescription.jobSummary ?? baseJobData.staticDetails.jobSummary,
        whyJoinUs: data_1.whyJoinUs,
        qualifications: aiJobDescription.educationalRequirements?.join(', ') ?? baseJobData.additionalRequirements.qualifications.join(', '),
        minSalary: baseJobData.additionalRequirements.minSalary ?? '',
        maxSalary: baseJobData.additionalRequirements.maxSalary ?? '',
        primarySkills: baseJobData.skills.primary.map((s) => ({
            name: s.name,
            minExp: s.minExp,
            maxExp: s.maxExp,
            level: s.level,
            isExpert: s.isExpert,
        })),
        secondarySkills: baseJobData.skills.secondary.map((s) => ({
            name: s.name,
            minExp: s.minExp,
            maxExp: s.maxExp,
            level: s.level,
            isExpert: s.isExpert,
        })),
        keyResponsibilities: aiJobDescription.keyResponsibilities ?? [],
        primaryRequirements: aiJobDescription.primaryRequirements ?? [],
        secondaryRequirements: aiJobDescription.secondaryRequirements ?? [],
        educationalRequirements: aiJobDescription.educationalRequirements ?? [],
        inlineStyles: `<style>${styleContent}</style>`,
    };
};
exports.formatAiJobDataForPdf = formatAiJobDataForPdf;
