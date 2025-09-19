import { prisma } from "../config/db";
import { whyJoinUs } from "../constants/data";

export type SkillInfo = {
  id: string;
  name: string;
  minExp: string | number;
  maxExp: string | number;
  level: string;
  isExpert: boolean;
};

export type JobDetailsJson = {
  jobRole: string;
  country: string;
  currency: string;
  currencySymbol: string;
  customer: string;
  jobType: string;
  employmentType?: string;
  skills: {
    primary: SkillInfo[];
    secondary: SkillInfo[];
  };
  additionalRequirements: {
    minSalary: string;
    maxSalary: string;
    qualifications: string[];
  };
  staticDetails: {
    aboutUs: string;
    jobSummary: string;
  };
};


type FormatJobDataParams = {
  data: JobDetailsJson;
  logoData: string;
  styleContent: string;
};


export const getJobDescriptionJsonData = async (jobId: string) => {
  const job = await prisma.job.findUnique({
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

  if (!job) throw new Error('Job not found');

  const jobDetail = job.jobDetails;

  // Qualification list
  const qualifications = jobDetail?.jobDetailQualifications?.map((q: any) => q.qualification.name) ?? []

  const skillGroups: { primary: SkillInfo[]; secondary: SkillInfo[] } = {
    primary: [],
    secondary: [],
  };

  for (const js of job.jobSkills) {
    const skillInfo: SkillInfo = {
      id: js.skillId,
      name: js.skill.name,
      minExp: js.skillLevel?.minExp ?? '',
      maxExp: js.skillLevel?.maxExp ?? '',
      level: js.skillLevel?.name ?? '',
      isExpert: js.skillLevel?.name === 'EXPERT',
    };

    if (js.type === 'PRIMARY') {
      skillGroups.primary.push(skillInfo);
    } else {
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
    totalPositions: (job as any).totalPositions ?? 1,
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

  

  export const formatJobDataForPdf = ({
    data,
    logoData,
    styleContent,
  }: FormatJobDataParams) => {
    return {
      logo: logoData,
      jobRole: data.jobRole,
      currencySymbol: data.currencySymbol,
      customer: data.customer,
      country: data.country,
      jobType: data.jobType,
      employmentType: data.employmentType ?? '',
      jobSummary: data.staticDetails.jobSummary ?? '',
      whyJoinUs,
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

  export const formatAiJobDataForPdf = async (jobId: string, aiJobDescription: any, logoData: string, styleContent: string) => {
    const baseJobData = await getJobDescriptionJsonData(jobId);

    return {
      logo: logoData,
      jobRole: baseJobData.jobRole,
      currencySymbol: baseJobData.currencySymbol,
      customer: baseJobData.customer,
      country: baseJobData.country,
      jobType: baseJobData.jobType,
      employmentType: baseJobData.employmentType ?? '',
      jobSummary: aiJobDescription.jobSummary ?? baseJobData.staticDetails.jobSummary,
      whyJoinUs,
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
  