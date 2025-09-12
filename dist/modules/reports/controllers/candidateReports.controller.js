"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.exportCandidateCsv = exports.getAllCandidates = void 0;
const client_1 = require("@prisma/client");
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
const json2csv_1 = require("json2csv");
const prisma = new client_1.PrismaClient();
// New function to get all candidates with comprehensive data
const getAllCandidates = async (req, res) => {
    try {
        const { search, page = 1, limit = 10 } = req.query;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 10;
        const offset = (pageNum - 1) * limitNum;
        // Build where clause for search
        // Search functionality supports:
        // - name: candidate first name or last name
        // - email: candidate email
        // - customer.name: customer name
        // - customer.project.name: project name
        const whereClause = {};
        if (search) {
            whereClause.OR = [
                // Search by candidate name
                { firstName: { contains: search, mode: 'insensitive' } },
                { lastName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
                // Search by customer name through candidateJobs
                {
                    candidateJobs: {
                        some: {
                            job: {
                                customer: {
                                    name: { contains: search, mode: 'insensitive' }
                                }
                            }
                        }
                    }
                },
                // Search by project name through candidateJobs
                {
                    candidateJobs: {
                        some: {
                            job: {
                                customer: {
                                    projects: {
                                        some: {
                                            name: { contains: search, mode: 'insensitive' }
                                        }
                                    }
                                }
                            }
                        }
                    }
                },
                // Search by candidate job status
                {
                    candidateJobs: {
                        some: {
                            statuses: {
                                some: {
                                    status: search // Must match CandidateJobStatusValue enum
                                }
                            }
                        }
                    }
                }
            ];
        }
        // Fetch candidates with selected details
        const [candidates, totalCount] = await Promise.all([
            prisma.candidate.findMany({
                where: whereClause,
                include: {
                    candidateJobs: {
                        include: {
                            job: {
                                include: {
                                    jobRole: true,
                                    jobType: true,
                                    country: true,
                                    customer: {
                                        include: {
                                            projects: true
                                        }
                                    },
                                    employmentType: true,
                                    currentStatus: true
                                }
                            },
                            currentStatus: true,
                            statuses: true,
                            resumes: true,
                            testReports: true,
                            offerLetters: true
                        }
                    }
                },
                orderBy: { createdAt: "desc" },
                skip: offset,
                take: limitNum
            }),
            prisma.candidate.count({ where: whereClause })
        ]);
        // Transform data to match frontend expectations
        const results = candidates.map((candidate) => ({
            id: candidate.id,
            firstName: candidate.firstName,
            lastName: candidate.lastName,
            email: candidate.email,
            phone: candidate.phone,
            isActive: candidate.isActive,
            createdAt: candidate.createdAt,
            updatedAt: candidate.updatedAt,
            deletedAt: candidate.deletedAt,
            candidateJobs: candidate.candidateJobs.map((cj) => ({
                id: cj.id,
                candidateId: cj.candidateId,
                jobId: cj.jobId,
                currentStatusId: cj.currentStatusId,
                testLink: cj.testLink,
                testSentAt: cj.testSentAt,
                testCompletedAt: cj.testCompletedAt,
                createdAt: cj.createdAt,
                updatedAt: cj.updatedAt,
                deletedAt: cj.deletedAt,
                isActive: cj.isActive,
                scheduleAccessKey: cj.scheduleAccessKey,
                job: {
                    id: cj.job.id,
                    jobId: cj.job.jobId,
                    description: cj.job.description,
                    jobSummary: cj.job.jobSummary,
                    isTestRequired: cj.job.isTestRequired,
                    totalPositions: cj.job.totalPositions,
                    isActive: cj.job.isActive,
                    createdAt: cj.job.createdAt,
                    updatedAt: cj.job.updatedAt,
                    deletedAt: cj.job.deletedAt,
                    jobRole: cj.job.jobRole,
                    country: cj.job.country,
                    jobType: cj.job.jobType,
                    customer: cj.job.customer,
                    employmentType: cj.job.employmentType,
                    currentStatus: cj.job.currentStatus
                },
                currentStatus: cj.currentStatus || null,
                statuses: cj.statuses || [],
                resumes: cj.resumes || [],
                testReports: cj.testReports.map((tr) => ({
                    id: tr.id,
                    candidateJobId: tr.candidateJobId,
                    reportData: tr.reportData,
                    score: tr.score,
                    passed: tr.passed,
                    createdAt: tr.createdAt,
                    updatedAt: tr.updatedAt,
                    isActive: tr.isActive
                })),
                offerLetters: cj.offerLetters || []
            })),
            status: 'APPLIED' // Default status for backward compatibility
        }));
        const totalPages = Math.ceil(totalCount / limitNum);
        return (0, response_1.successResponse)(res, {
            totalRecords: totalCount,
            page: pageNum,
            pageSize: limitNum,
            totalPages,
            results
        });
    }
    catch (error) {
        console.error("Error in getAllCandidates:", error);
        return (0, response_1.errorResponse)(res, {}, error, "Failed to fetch candidate data", statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.getAllCandidates = getAllCandidates;
// Export Candidates to CSV
const exportCandidateCsv = async (req, res) => {
    try {
        const { search = '', customerId, jobTypeId, status, isActive = 'true' } = req.query;
        // Build where clause for candidate search
        const whereClause = {
            isActive: isActive === 'true'
        };
        // Apply search filter
        if (search) {
            whereClause.OR = [
                // Search by candidate name
                { firstName: { contains: search, mode: 'insensitive' } },
                { lastName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
                // Search by customer name through candidateJobs
                {
                    candidateJobs: {
                        some: {
                            job: {
                                customer: {
                                    name: { contains: search, mode: 'insensitive' }
                                }
                            }
                        }
                    }
                },
                // Search by project name through candidateJobs
                {
                    candidateJobs: {
                        some: {
                            job: {
                                customer: {
                                    projects: {
                                        some: {
                                            name: { contains: search, mode: 'insensitive' }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            ];
        }
        // Fetch candidates with all related data for CSV export
        const candidates = await prisma.candidate.findMany({
            where: whereClause,
            include: {
                candidateJobs: {
                    where: {
                        isActive: true,
                        ...(customerId ? {
                            job: {
                                customerId: customerId
                            }
                        } : {}),
                        ...(jobTypeId ? {
                            job: {
                                jobTypeId: jobTypeId
                            }
                        } : {}),
                        ...(status ? {
                            currentStatus: {
                                status: status
                            }
                        } : {})
                    },
                    include: {
                        job: {
                            include: {
                                jobType: {
                                    select: {
                                        name: true
                                    }
                                },
                                customer: {
                                    select: {
                                        name: true,
                                        projects: {
                                            select: {
                                                name: true
                                            }
                                        }
                                    }
                                }
                            }
                        },
                        currentStatus: {
                            select: {
                                status: true
                            }
                        }
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });
        // Transform data for CSV export - Only include required fields
        const csvData = candidates
            .filter((candidate) => candidate.candidateJobs.length > 0) // Only candidates with job applications
            .flatMap((candidate) => candidate.candidateJobs.map((candidateJob) => {
            // Get project names
            const projectNames = candidateJob.job.customer?.projects
                ?.map((project) => project.name)
                ?.join(', ') || '';
            return {
                // Required columns for Candidate Reports CSV
                candidateName: `${candidate.firstName || ''} ${candidate.lastName || ''}`.trim() || 'Unknown Candidate',
                email: candidate.email || '',
                customer: candidateJob.job.customer?.name || '',
                project: projectNames,
                workType: candidateJob.job.jobType?.name || '',
                testStatus: candidateJob.currentStatus?.status || 'APPLIED'
            };
        }));
        // Define CSV fields/columns - Only include required columns for Candidate Reports
        const fields = [
            { label: 'Candidate Name', value: 'candidateName' },
            { label: 'Email', value: 'email' },
            { label: 'Customer', value: 'customer' },
            { label: 'Project', value: 'project' },
            { label: 'WorkType', value: 'workType' },
            { label: 'Test Status', value: 'testStatus' }
        ];
        // Generate CSV using json2csv Parser
        const parser = new json2csv_1.Parser({ fields });
        const csv = parser.parse(csvData);
        // Generate filename with timestamp
        const timestamp = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
        const filename = `candidates_export_${timestamp}.csv`;
        // Set response headers
        res.header('Content-Type', 'text/csv; charset=utf-8');
        res.header('Content-Disposition', `attachment; filename="${filename}"`);
        // Add BOM for proper Excel encoding
        res.send('\uFEFF' + csv);
    }
    catch (error) {
        console.error('Error exporting candidates CSV:', error);
        (0, response_1.errorResponse)(res, error, 'CSV export failed');
    }
};
exports.exportCandidateCsv = exportCandidateCsv;
