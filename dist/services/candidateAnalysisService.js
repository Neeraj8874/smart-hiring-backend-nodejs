"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const axios_1 = __importDefault(require("axios"));
class CandidateAnalysisService {
    constructor() {
        this.apiUrl = process.env.AI_API_URL || 'https://api.openai.com/v1';
        this.apiKey = process.env.AI_API_KEY || '';
        this.model = process.env.AI_MODEL || 'gpt-4o-mini';
        if (!this.apiKey) {
            throw new Error('AI_API_KEY is required in environment variables');
        }
    }
    async analyzeCandidateJobMatch(resumeData, jobDescription) {
        const prompt = this.buildAnalysisPrompt(resumeData, jobDescription);
        try {
            const response = await axios_1.default.post(`${this.apiUrl}/chat/completions`, {
                model: this.model,
                messages: [
                    {
                        role: 'system',
                        content: `You are an expert talent acquisition specialist. Analyze candidate-job matches thoroughly.
Weight factors: Experience & Projects (50%), Skills (30%), Education (20%).
Always respond with valid JSON only, no additional text.`
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                temperature: 0.7,
                max_tokens: 2000
            }, {
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json'
                }
            });
            let content = response.data.choices[0].message.content;
            // Remove markdown code blocks if present
            if (content.startsWith('```json')) {
                content = content.replace(/^```json\s*/, '').replace(/\s*```$/, '');
            }
            else if (content.startsWith('```')) {
                content = content.replace(/^```\s*/, '').replace(/\s*```$/, '');
            }
            const analysis = JSON.parse(content);
            // Ensure matchScore is between 0-100
            analysis.matchScore = Math.min(100, Math.max(0, analysis.matchScore));
            return analysis;
        }
        catch (error) {
            console.error('Error calling AI service for candidate analysis:', error);
            throw new Error('Failed to analyze candidate using AI');
        }
    }
    buildAnalysisPrompt(resumeData, jobDescription) {
        const jobSkills = jobDescription.jobSkills?.map(js => `${js.skill.name} (${js.type}, ${js.skillLevel.name})`).join(', ') || '';
        const jobQualifications = jobDescription.jobDetails?.jobDetailQualifications?.map(q => q.qualification.name).join(', ') || '';
        const candidateSkills = resumeData.skills?.join(', ') || '';
        return `Analyze this candidate's fit for the job position.

**Job Details:**
- Role: ${jobDescription.jobRole?.name || 'Not specified'}
- Summary: ${jobDescription.jobSummary || 'Not provided'}
- Key Responsibilities: ${jobDescription.keyResp?.join('; ') || 'Not specified'}
- Required Skills: ${jobSkills}
- Required Qualifications: ${jobQualifications}

**Candidate Profile:**
- Name: ${resumeData.name || 'Not provided'}
- Skills: ${candidateSkills}
- Experience Summary: ${resumeData.experience || 'Not provided'}
- Education: ${resumeData.education || 'Not provided'}
- Full Resume Text:
${resumeData.rawText || 'Not available'}

**Analysis Requirements:**
1. Calculate a match score (0-100) with this weighting:
   - Experience & Projects: 50%
   - Technical Skills: 30%
   - Education & Qualifications: 20%

2. Identify match reasons (strengths that align with job requirements)
3. List missing skills or gaps
4. Highlight candidate's key strengths
5. Create a 30-60-90 day onboarding plan
6. Provide actionable notes for the talent acquisition team

Return your analysis in this exact JSON format:
{
  "matchScore": number (0-100),
  "matchReasons": string[] (3-5 specific reasons why candidate is a good fit),
  "missingSkills": string[] (skills or experience gaps),
  "strengths": string[] (3-5 key strengths of the candidate),
  "onboardingPlan": string (detailed 30-60-90 day plan),
  "talentAcqNotes": string (specific recommendations for recruiters - interview focus areas, red flags, selling points)
}`;
    }
    /**
     * Batch analyze multiple candidates for a job
     */
    async batchAnalyzeCandidates(candidatesData, jobDescription) {
        const results = await Promise.allSettled(candidatesData.map(async ({ resumeData, candidateJobId }) => {
            try {
                const analysis = await this.analyzeCandidateJobMatch(resumeData, jobDescription);
                return { candidateJobId, analysis };
            }
            catch (error) {
                return {
                    candidateJobId,
                    analysis: null,
                    error: error instanceof Error ? error.message : 'Analysis failed'
                };
            }
        }));
        return results.map((result, index) => {
            if (result.status === 'fulfilled') {
                return result.value;
            }
            else {
                return {
                    candidateJobId: candidatesData[index].candidateJobId,
                    analysis: null,
                    error: result.reason?.message || 'Analysis failed'
                };
            }
        });
    }
}
exports.default = new CandidateAnalysisService();
