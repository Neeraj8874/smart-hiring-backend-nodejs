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
  project: string;
  jobType: string;
  employmentType?: string;
  workingCondition?: string;
  skills: {
    primary: SkillInfo[];
    secondary: SkillInfo[];
  };
  additionalRequirements: {
    minSalary: string;
    maxSalary: string;
    qualification: string;
    experienceRange: string;
  };
  staticDetails: {
    aboutUs: string;
    jobSummary: string;
  };
};


type FormatJobDataParams = {
  data: JobDetailsJson;
  logoData: string;
  whyJoinUs: string;
  styleContent: string;
};


export const getJobDescriptionJsonData = async (jobId: string) => {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      jobRole: true,
      country: true,
      project: true,
      jobType: true,
      jobSkills: {
        include: {
          skill: true,
          skillLevel: true,
        },
      },
      employmentType: true,
      workingCondition: true,
      jobDetails: {
        include: {
          jobDetailQualifications: {
            include: { qualification: true },
          },
        },
      },
    },
  });

  if (!job) throw new Error('Job not found');

  const jobDetail = job.jobDetails;

  // Qualification list
  const qualifications = jobDetail?.jobDetailQualifications?.map(
    (q: any) => q.qualification?.name
  ) ?? [];

  type SkillInfo = {
    id: string;
    name: string;
    minExp: string | number;
    maxExp: string | number;
    level: string;
    isExpert: boolean;
  };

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

  return {
    jobRole: job.jobRole.name,
    country: job.country.name,
    currency: job.country.currency,
    currencySymbol: job.country.currencySymbol,
    project: job.project?.name ?? '',
    jobType: job.jobType.name,
    employmentType: job.employmentType?.name ?? '',
    workingCondition: job.workingCondition?.name ?? '',
    skills: skillGroups,
    additionalRequirements: {
      minSalary: jobDetail?.minSalary?.toString() ?? '',
      maxSalary: jobDetail?.maxSalary?.toString() ?? '',
      qualification: qualifications.join(', '), // comma-separated
      experienceRange:
        job.experienceMin && job.experienceMax
          ? `${job.experienceMin} to ${job.experienceMax} years`
          : job.experienceMin
          ? `From ${job.experienceMin} years`
          : job.experienceMax
          ? `Up to ${job.experienceMax} years`
          : '',
    },
    staticDetails: {
      jobSummary: job.jobSummary ?? '',
      aboutUs: whyJoinUs,
    },
  };
};

  

  export const formatJobDataForPdf = ({
    data,
    logoData,
    whyJoinUs,
    styleContent,
  }: FormatJobDataParams) => {
    return {
      logo: logoData,
      jobRole: data.jobRole,
      currencySymbol: data.currency,
      project: data.project,
      country: data.country,
      jobType: data.jobType,
      employmentType: data.employmentType ?? '',
      workingCondition: data.workingCondition ?? '',
      jobSummary: data.staticDetails.jobSummary,
      aboutUs: whyJoinUs,
      qualification: data.additionalRequirements.qualification,
      minSalary: data.additionalRequirements.minSalary,
      maxSalary: data.additionalRequirements.maxSalary,
      experienceRange: data.additionalRequirements.experienceRange,
      primarySkills: data.skills.primary.map((s) => s.name).join(', '),
      secondarySkills: data.skills.secondary.map((s) => s.name).join(', '),
      inlineStyles: `<style>${styleContent}</style>`,
    };
  };
  