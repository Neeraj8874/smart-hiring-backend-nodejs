"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCandidatesWithAnalysis = exports.batchAnalyzeCandidates = exports.analyzeSingleCandidate = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
const candidateAnalysisService_1 = __importDefault(require("../../../services/candidateAnalysisService"));
const OCR_SERVICE_URL = process.env.OCR_SERVICE_URL || 'http://13.220.100.152:5000/parse-resume';
/**
 * Analyze a single candidate-job match
 * POST /api/candidate-jobs/:id/analyze
 */
const analyzeSingleCandidate = async (req, res) => {
    try {
        const { id: candidateJobId } = req.params;
        if (!candidateJobId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Candidate Job ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Fetch candidate job with all necessary relations
        const candidateJob = await db_1.prisma.candidateJob.findUnique({
            where: { id: candidateJobId },
            include: {
                candidate: true,
                resumes: {
                    where: { isActive: true },
                    orderBy: { uploadedAt: 'desc' },
                    take: 1
                },
                job: {
                    include: {
                        jobRole: true,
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
                    }
                }
            }
        });
        if (!candidateJob) {
            (0, response_1.errorResponse)(res, {}, {}, 'Candidate Job not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        if (!candidateJob.resumes || candidateJob.resumes.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'No resume found for this candidate', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const resume = candidateJob.resumes[0];
        let resumeData = resume.parsedData;
        // If no parsed data, try to parse from resume URL
        if (!resumeData || !resumeData.skills) {
            if (resume.resumeUrl) {
                try {
                    // Call OCR service to parse resume
                    const formData = new FormData();
                    // Note: You might need to fetch the file from S3 first
                    // This is a simplified version
                    (0, response_1.errorResponse)(res, {}, {}, 'Resume needs to be re-parsed. Please re-upload.', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                catch (error) {
                    (0, response_1.errorResponse)(res, {}, {}, 'Failed to parse resume', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
                    return;
                }
            }
        }
        // Perform AI analysis
        const analysis = await candidateAnalysisService_1.default.analyzeCandidateJobMatch(resumeData, candidateJob.job);
        // Save analysis to database
        const savedAnalysis = await db_1.prisma.candidateJobAnalysis.upsert({
            where: { candidateJobId },
            update: {
                matchScore: analysis.matchScore,
                matchReasons: analysis.matchReasons,
                missingSkills: analysis.missingSkills,
                strengths: analysis.strengths,
                onboardingPlan: analysis.onboardingPlan,
                talentAcqNotes: analysis.talentAcqNotes,
                fullAnalysis: analysis,
                updatedAt: new Date()
            },
            create: {
                candidateJobId,
                matchScore: analysis.matchScore,
                matchReasons: analysis.matchReasons,
                missingSkills: analysis.missingSkills,
                strengths: analysis.strengths,
                onboardingPlan: analysis.onboardingPlan,
                talentAcqNotes: analysis.talentAcqNotes,
                fullAnalysis: analysis
            }
        });
        (0, response_1.successResponse)(res, {
            candidateJobId,
            analysis: savedAnalysis,
            candidate: {
                id: candidateJob.candidate.id,
                name: `${candidateJob.candidate.firstName} ${candidateJob.candidate.lastName}`,
                email: candidateJob.candidate.email
            }
        }, {}, 'Candidate analyzed successfully', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (error) {
        console.error('Error analyzing candidate:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to analyze candidate', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.analyzeSingleCandidate = analyzeSingleCandidate;
/**
 * Batch analyze multiple candidates for a job
 * POST /api/jobs/:jobId/analyze-candidates
 */
const batchAnalyzeCandidates = async (req, res) => {
    try {
        const { jobId } = req.params;
        const { candidateJobIds } = req.body;
        if (!jobId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Job ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Fetch job details
        const job = await db_1.prisma.job.findUnique({
            where: { id: jobId },
            include: {
                jobRole: true,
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
            }
        });
        if (!job) {
            (0, response_1.errorResponse)(res, {}, {}, 'Job not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Build query for candidates
        const whereClause = {
            jobId,
            isActive: true,
            resumes: {
                some: {
                    isActive: true
                }
            }
        };
        // If specific candidate job IDs provided, filter by them
        if (candidateJobIds && Array.isArray(candidateJobIds) && candidateJobIds.length > 0) {
            whereClause.id = { in: candidateJobIds };
        }
        // Fetch all candidate jobs for this job
        const candidateJobs = await db_1.prisma.candidateJob.findMany({
            where: whereClause,
            include: {
                candidate: true,
                resumes: {
                    where: { isActive: true },
                    orderBy: { uploadedAt: 'desc' },
                    take: 1
                }
            }
        });
        if (candidateJobs.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'No candidates found for analysis', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Prepare data for batch analysis
        const candidatesData = candidateJobs
            .filter(cj => cj.resumes && cj.resumes.length > 0 && cj.resumes[0].parsedData)
            .map(cj => ({
            candidateJobId: cj.id,
            resumeData: cj.resumes[0].parsedData
        }));
        if (candidatesData.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'No candidates with parsed resumes found', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Batch analyze
        const analysisResults = await candidateAnalysisService_1.default.batchAnalyzeCandidates(candidatesData, job);
        // Save all analyses to database
        const savePromises = analysisResults.map(async (result) => {
            if (!result.error && result.analysis) {
                return db_1.prisma.candidateJobAnalysis.upsert({
                    where: { candidateJobId: result.candidateJobId },
                    update: {
                        matchScore: result.analysis.matchScore,
                        matchReasons: result.analysis.matchReasons,
                        missingSkills: result.analysis.missingSkills,
                        strengths: result.analysis.strengths,
                        onboardingPlan: result.analysis.onboardingPlan,
                        talentAcqNotes: result.analysis.talentAcqNotes,
                        fullAnalysis: result.analysis,
                        updatedAt: new Date()
                    },
                    create: {
                        candidateJobId: result.candidateJobId,
                        matchScore: result.analysis.matchScore,
                        matchReasons: result.analysis.matchReasons,
                        missingSkills: result.analysis.missingSkills,
                        strengths: result.analysis.strengths,
                        onboardingPlan: result.analysis.onboardingPlan,
                        talentAcqNotes: result.analysis.talentAcqNotes,
                        fullAnalysis: result.analysis
                    }
                });
            }
            return null;
        });
        await Promise.all(savePromises);
        const successCount = analysisResults.filter(r => !r.error).length;
        const errorCount = analysisResults.filter(r => r.error).length;
        (0, response_1.successResponse)(res, {
            total: candidatesData.length,
            analyzed: successCount,
            failed: errorCount,
            results: analysisResults
        }, {}, `Analyzed ${successCount} candidates successfully`, statusCodes_1.HTTP_STATUS.OK);
    }
    catch (error) {
        console.error('Error in batch analysis:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to analyze candidates', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.batchAnalyzeCandidates = batchAnalyzeCandidates;
/**
 * Get candidates for a job with their analysis (sorted by match score)
 * GET /api/jobs/:jobId/candidates-with-analysis
 */
const getCandidatesWithAnalysis = async (req, res) => {
    try {
        const { jobId } = req.params;
        const { sortBy = 'matchScore', order = 'desc', minScore, maxScore } = req.query;
        if (!jobId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Job ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const whereClause = {
            jobId,
            isActive: true
        };
        // Fetch candidates with their analysis
        const candidateJobs = await db_1.prisma.candidateJob.findMany({
            where: whereClause,
            include: {
                candidate: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                        phone: true
                    }
                },
                analysis: true,
                currentStatus: {
                    select: {
                        status: true
                    }
                },
                resumes: {
                    where: { isActive: true },
                    select: {
                        id: true,
                        resumeUrl: true,
                        uploadedAt: true
                    },
                    orderBy: { uploadedAt: 'desc' },
                    take: 1
                }
            }
        });
        // Filter by score range if provided
        let filteredCandidates = candidateJobs;
        if (minScore !== undefined || maxScore !== undefined) {
            filteredCandidates = candidateJobs.filter(cj => {
                if (!cj.analysis)
                    return false;
                const score = cj.analysis.matchScore;
                if (minScore !== undefined && score < Number(minScore))
                    return false;
                if (maxScore !== undefined && score > Number(maxScore))
                    return false;
                return true;
            });
        }
        // Sort candidates
        const sortedCandidates = filteredCandidates.sort((a, b) => {
            const scoreA = a.analysis?.matchScore ?? -1;
            const scoreB = b.analysis?.matchScore ?? -1;
            if (sortBy === 'matchScore') {
                return order === 'desc' ? scoreB - scoreA : scoreA - scoreB;
            }
            return 0;
        });
        (0, response_1.successResponse)(res, {
            total: sortedCandidates.length,
            candidates: sortedCandidates.map(cj => ({
                candidateJobId: cj.id,
                candidate: cj.candidate,
                matchScore: cj.analysis?.matchScore,
                strengths: cj.analysis?.strengths,
                matchReasons: cj.analysis?.matchReasons,
                missingSkills: cj.analysis?.missingSkills,
                onboardingPlan: cj.analysis?.onboardingPlan,
                talentAcqNotes: cj.analysis?.talentAcqNotes,
                hasAnalysis: !!cj.analysis,
                currentStatus: cj.currentStatus?.status,
                resumeUrl: cj.resumes[0]?.resumeUrl
            }))
        }, {}, 'Candidates fetched successfully', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (error) {
        console.error('Error fetching candidates with analysis:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to fetch candidates', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.getCandidatesWithAnalysis = getCandidatesWithAnalysis;
