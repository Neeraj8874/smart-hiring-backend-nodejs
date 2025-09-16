import axios from 'axios';

interface JobData {
  jobRole?: { name: string } | null;
  jobSummary?: string | null;
  description?: string | null;
  keyResp: string[];
  jobSkills?: Array<{
    skill: { name: string };
    type: string;
    skillLevel: { name: string };
  }>;
  jobDetails?: {
    jobDetailQualifications?: Array<{
      qualification: { name: string };
    }>;
    minSalary?: number | null;
    maxSalary?: number | null;
  } | null;
  customer?: { name: string } | null;
  country?: { name: string } | null;
  jobType?: { name: string } | null;
  employmentType?: { name: string } | null;
}

interface AiJobDescription {
  jobSummary: string;
  keyResponsibilities: string[];
  primaryRequirements: string[];
  secondaryRequirements: string[];
  educationalRequirements: string[];
}

class AiService {
  private apiUrl: string;
  private apiKey: string;
  private model: string;

  constructor() {
    this.apiUrl = process.env.AI_API_URL || 'https://api.openai.com/v1';
    this.apiKey = process.env.AI_API_KEY || '';
    this.model = process.env.AI_MODEL || 'gpt-4o-mini';

    if (!this.apiKey) {
      throw new Error('AI_API_KEY is required in environment variables');
    }
  }

  async generateJobDescription(jobData: JobData): Promise<AiJobDescription> {
    const prompt = this.buildPrompt(jobData);

    try {
      const response = await axios.post(
        `${this.apiUrl}/chat/completions`,
        {
          model: this.model,
          messages: [
            {
              role: 'system',
              content: 'You are an expert HR professional who creates comprehensive job descriptions. Always respond with valid JSON only, no additional text.'
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.7,
          max_tokens: 1500
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      let content = response.data.choices[0].message.content;

      // Remove markdown code blocks if present
      if (content.startsWith('```json')) {
        content = content.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (content.startsWith('```')) {
        content = content.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }

      return JSON.parse(content);
    } catch (error) {
      console.error('Error calling AI service:', error);
      throw new Error('Failed to generate job description using AI');
    }
  }

  private buildPrompt(jobData: JobData): string {
    const skills = jobData.jobSkills?.map(js => `${js.skill.name} (${js.skillLevel.name})`).join(', ') || '';
    const qualifications = jobData.jobDetails?.jobDetailQualifications?.map(q => q.qualification.name).join(', ') || '';
    const salaryRange = jobData.jobDetails?.minSalary && jobData.jobDetails?.maxSalary
      ? `${jobData.jobDetails.minSalary} - ${jobData.jobDetails.maxSalary}`
      : '';

    return `
Based on the following job information, generate a comprehensive job description with the specified structure:

Job Role: ${jobData.jobRole?.name || 'Not specified'}
Location: ${jobData.country?.name || 'Not specified'}
Job Type: ${jobData.jobType?.name || 'Not specified'}
Employment Type: ${jobData.employmentType || 'Not specified'}
Current Job Summary: ${jobData.jobSummary || 'Not provided'}
Current Description: ${jobData.description || 'Not provided'}
Current Key Responsibilities: ${jobData.keyResp.join(', ') || 'Not provided'}
Required Skills: ${skills}
Qualifications: ${qualifications}
Salary Range: ${salaryRange}

Generate a professional job description with the following structure and return it as a JSON object:

{
  "jobSummary": "A compelling 2-3 sentence overview of the role",
  "keyResponsibilities": ["responsibility 1", "responsibility 2", "responsibility 3", "responsibility 4", "responsibility 5"],
  "primaryRequirements": ["primary requirement 1", "primary requirement 2", "primary requirement 3", "primary requirement 4", "primary requirement 5", "primary requirement 6"],
  "secondaryRequirements": ["secondary requirement 1", "secondary requirement 2", "secondary requirement 3", "secondary requirement 4", "secondary requirement 5"],
  "educationalRequirements": ["educational requirement 1", "educational requirement 2"]
}

Guidelines:
- Job summary should be engaging and highlight the role's impact without mentioning specific company names
- Key responsibilities should be specific, measurable, and action-oriented
- Primary requirements are must-haves for the role (include 6 comprehensive requirements)
- Secondary requirements are nice-to-haves or preferred qualifications (include 5 detailed requirements)
- Educational requirements should specify degree level, field of study, and any certifications
- Use professional language and industry-standard terminology
- Focus on role requirements rather than company-specific details
- Ensure all arrays have at least the specified number of items
`;
  }
}

export default new AiService();