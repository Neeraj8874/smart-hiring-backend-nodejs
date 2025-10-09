"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.exportCandidateCsv = exports.getAllCandidates = void 0;
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
const db_1 = require("../../../config/db");
// Enhanced function to get all candidates with comprehensive multi-filter support
const getAllCandidates = async (req, res) => {
    try {
        // Extract parameters from query string (GET) or body (POST)
        const params = req.method === 'GET' ? req.query : req.body;
        const { search, page = 1, limit = 10, 
        // Multi-filter parameters (arrays)
        customerIds = [], statuses = [], projectIds = [], workTypeIds = [], jobRoleIds = [], countryIds = [], employmentTypeIds = [], qualificationIds = [], skillIds = [], skillLevelIds = [], minSalary, maxSalary, isTestRequired } = params;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 10;
        const offset = (pageNum - 1) * limitNum;
        // Build where clause for candidates
        const whereClause = {
            isActive: true
        };
        // Enhanced Search with multiple terms and full name support
        if (search) {
            const searchTerms = Array.isArray(search)
                ? search.filter(term => term && typeof term === 'string' && term.trim().length > 0)
                : typeof search === 'string' && search.trim() ? [search.trim()] : [];
            if (searchTerms.length > 0) {
                whereClause.OR = searchTerms.map(searchTerm => {
                    const searchConditions = [
                        // Individual field searches
                        { firstName: { contains: searchTerm, mode: 'insensitive' } },
                        { lastName: { contains: searchTerm, mode: 'insensitive' } },
                        { email: { contains: searchTerm, mode: 'insensitive' } },
                        { phone: { contains: searchTerm, mode: 'insensitive' } }
                    ];
                    // Full name search - split search term into words and match firstName + lastName
                    const words = searchTerm.trim().split(/\s+/).filter((word) => word.length > 0);
                    if (words.length >= 2) {
                        // For multi-word searches, try different combinations
                        for (let i = 0; i < words.length; i++) {
                            for (let j = i + 1; j < words.length; j++) {
                                const firstName = words[i];
                                const lastName = words[j];
                                // Match firstName in firstName field AND lastName in lastName field
                                searchConditions.push({
                                    AND: [
                                        { firstName: { contains: firstName, mode: 'insensitive' } },
                                        { lastName: { contains: lastName, mode: 'insensitive' } }
                                    ]
                                });
                                // Also try reverse order (lastName in firstName field AND firstName in lastName field)
                                searchConditions.push({
                                    AND: [
                                        { firstName: { contains: lastName, mode: 'insensitive' } },
                                        { lastName: { contains: firstName, mode: 'insensitive' } }
                                    ]
                                });
                            }
                        }
                    }
                    // Search through job applications
                    searchConditions.push({
                        candidateJobs: {
                            some: {
                                job: {
                                    OR: [
                                        { jobId: { contains: searchTerm, mode: 'insensitive' } },
                                        { description: { contains: searchTerm, mode: 'insensitive' } },
                                        { jobSummary: { contains: searchTerm, mode: 'insensitive' } },
                                        { jobRole: { name: { contains: searchTerm, mode: 'insensitive' } } },
                                        { jobType: { name: { contains: searchTerm, mode: 'insensitive' } } },
                                        { country: { name: { contains: searchTerm, mode: 'insensitive' } } },
                                        { customer: { name: { contains: searchTerm, mode: 'insensitive' } } },
                                        { employmentType: { name: { contains: searchTerm, mode: 'insensitive' } } },
                                    ]
                                }
                            }
                        }
                    });
                    return { OR: searchConditions };
                });
            }
        }
        // Multi-select filters with proper array handling
        const arrayFilters = [
            { field: 'customerIds', values: customerIds },
            { field: 'projectIds', values: projectIds },
            { field: 'workTypeIds', values: workTypeIds },
            { field: 'jobRoleIds', values: jobRoleIds },
            { field: 'countryIds', values: countryIds },
            { field: 'employmentTypeIds', values: employmentTypeIds }
        ];
        // Apply filters through candidateJobs relation
        const candidateJobFilters = {};
        // Customer filter
        const validCustomerIds = Array.isArray(customerIds)
            ? customerIds.filter(id => id && typeof id === 'string')
            : [];
        if (validCustomerIds.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                customerId: { in: validCustomerIds }
            };
        }
        // Project filter (through customer.projects)
        const validProjectIds = Array.isArray(projectIds)
            ? projectIds.filter(id => id && typeof id === 'string')
            : [];
        if (validProjectIds.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                customer: {
                    ...candidateJobFilters.job?.customer,
                    projects: {
                        some: {
                            id: { in: validProjectIds }
                        }
                    }
                }
            };
        }
        // WorkType filter (jobType) - filter by job type names instead of IDs
        const validWorkTypeNames = Array.isArray(workTypeIds)
            ? workTypeIds.filter(name => name && typeof name === 'string')
            : [];
        if (validWorkTypeNames.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                jobType: {
                    name: { in: validWorkTypeNames }
                }
            };
        }
        // Job Role filter
        const validJobRoleIds = Array.isArray(jobRoleIds)
            ? jobRoleIds.filter(id => id && typeof id === 'string')
            : [];
        if (validJobRoleIds.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                jobRoleId: { in: validJobRoleIds }
            };
        }
        // Country filter
        const validCountryIds = Array.isArray(countryIds)
            ? countryIds.filter(id => id && typeof id === 'string')
            : [];
        if (validCountryIds.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                countryId: { in: validCountryIds }
            };
        }
        // Employment Type filter
        const validEmploymentTypeIds = Array.isArray(employmentTypeIds)
            ? employmentTypeIds.filter(id => id && typeof id === 'string')
            : [];
        if (validEmploymentTypeIds.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                employmentTypeId: { in: validEmploymentTypeIds }
            };
        }
        // Status filter (using CandidateJobStatusValue enum)
        const validStatuses = Array.isArray(statuses)
            ? statuses.filter(s => [
                'APPLIED', 'TEST_SENT', 'TEST_COMPLETED', 'TEST_PASSED', 'TEST_FAILED',
                'HIRED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'REJECTED',
                'ON_HOLD', 'CLOSED'
            ].includes(s))
            : [];
        if (validStatuses.length > 0) {
            candidateJobFilters.currentStatus = {
                status: { in: validStatuses }
            };
        }
        // Skills filter
        const validSkillIds = Array.isArray(skillIds)
            ? skillIds.filter(id => id && typeof id === 'string')
            : [];
        if (validSkillIds.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                jobSkills: {
                    some: {
                        isActive: true,
                        skillId: { in: validSkillIds }
                    }
                }
            };
        }
        // Skill Level filter
        const validSkillLevelIds = Array.isArray(skillLevelIds)
            ? skillLevelIds.filter(id => id && typeof id === 'string')
            : [];
        if (validSkillLevelIds.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                jobSkills: {
                    some: {
                        ...candidateJobFilters.job?.jobSkills?.some,
                        isActive: true,
                        skillLevelId: { in: validSkillLevelIds }
                    }
                }
            };
        }
        // Qualifications filter
        const validQualificationIds = Array.isArray(qualificationIds)
            ? qualificationIds.filter(id => id && typeof id === 'string')
            : [];
        if (validQualificationIds.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                jobDetails: {
                    jobDetailQualifications: {
                        some: {
                            isActive: true,
                            qualificationId: { in: validQualificationIds }
                        }
                    }
                }
            };
        }
        // Salary range filter
        if (minSalary || maxSalary) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                jobDetails: {
                    ...candidateJobFilters.job?.jobDetails,
                    AND: candidateJobFilters.job?.jobDetails?.AND || []
                }
            };
            if (minSalary) {
                candidateJobFilters.job.jobDetails.AND.push({
                    minSalary: { gte: parseInt(minSalary) }
                });
            }
            if (maxSalary) {
                candidateJobFilters.job.jobDetails.AND.push({
                    maxSalary: { lte: parseInt(maxSalary) }
                });
            }
        }
        // Boolean filters
        if (typeof isTestRequired === 'boolean') {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                isTestRequired: isTestRequired
            };
        }
        else if (isTestRequired !== undefined) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                isTestRequired: isTestRequired === 'true'
            };
        }
        // Apply candidateJob filters if any exist
        if (Object.keys(candidateJobFilters).length > 0) {
            whereClause.candidateJobs = {
                some: candidateJobFilters
            };
        }
        // Fetch candidates with all related data
        let candidates, totalCount;
        try {
            [candidates, totalCount] = await Promise.all([
                db_1.prisma.candidate.findMany({
                    where: whereClause,
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                        phone: true,
                        createdAt: true,
                        updatedAt: true,
                        // Job applications
                        candidateJobs: {
                            select: {
                                id: true,
                                testLink: true,
                                testSentAt: true,
                                testCompletedAt: true,
                                createdAt: true,
                                updatedAt: true,
                                currentStatus: {
                                    select: {
                                        id: true,
                                        status: true,
                                        createdAt: true
                                    }
                                },
                                // Job details
                                job: {
                                    select: {
                                        id: true,
                                        jobId: true,
                                        description: true,
                                        jobSummary: true,
                                        isTestRequired: true,
                                        jobRole: {
                                            select: {
                                                id: true,
                                                name: true
                                            }
                                        },
                                        customer: {
                                            select: {
                                                id: true,
                                                name: true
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
                                        },
                                        jobType: {
                                            select: {
                                                id: true,
                                                name: true
                                            }
                                        },
                                        country: {
                                            select: {
                                                id: true,
                                                name: true,
                                                currency: true,
                                                currencySymbol: true
                                            }
                                        },
                                        employmentType: {
                                            select: {
                                                id: true,
                                                name: true
                                            }
                                        },
                                        currentStatus: {
                                            select: {
                                                status: true
                                            }
                                        },
                                        jobDetails: {
                                            select: {
                                                minSalary: true,
                                                maxSalary: true
                                            }
                                        }
                                    }
                                },
                                // Test reports
                                testReports: {
                                    select: {
                                        id: true,
                                        reportData: true,
                                        score: true,
                                        passed: true,
                                        createdAt: true
                                    }
                                }
                            }
                        }
                    },
                    orderBy: [
                        { createdAt: 'desc' },
                        { firstName: 'asc' },
                        { lastName: 'asc' }
                    ],
                    skip: offset,
                    take: limitNum
                }),
                db_1.prisma.candidate.count({ where: whereClause })
            ]);
        }
        catch (dbError) {
            console.error('Database query error:', dbError);
            (0, response_1.errorResponse)(res, {}, dbError, 'Failed to fetch candidate reports', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            return;
        }
        // Transform the data for better readability
        const results = candidates.map(candidate => {
            // Filter applications based on active filters
            let filteredApplications = candidate.candidateJobs;
            // If customer filter is applied, show only applications from that customer
            if (validCustomerIds.length > 0) {
                filteredApplications = candidate.candidateJobs.filter((cj) => validCustomerIds.includes(cj.job.customer.id));
            }
            // If project filter is applied, show only applications from those projects
            if (validProjectIds.length > 0) {
                filteredApplications = filteredApplications.filter((cj) => cj.job.customer.projects.some((project) => validProjectIds.includes(project.id)));
            }
            // If workType filter is applied, show only applications with those work types
            if (validWorkTypeNames.length > 0) {
                filteredApplications = filteredApplications.filter((cj) => validWorkTypeNames.includes(cj.job.jobType.name));
            }
            // If status filter is applied, show only applications with those statuses
            if (validStatuses.length > 0) {
                filteredApplications = filteredApplications.filter((cj) => validStatuses.includes(cj.currentStatus?.status));
            }
            // If jobRole filter is applied, show only applications for those roles
            if (validJobRoleIds.length > 0) {
                filteredApplications = filteredApplications.filter((cj) => validJobRoleIds.includes(cj.job.jobRole.id));
            }
            // If country filter is applied, show only applications from those countries
            if (validCountryIds.length > 0) {
                filteredApplications = filteredApplications.filter((cj) => validCountryIds.includes(cj.job.country.id));
            }
            // If employmentType filter is applied, show only applications with those employment types
            if (validEmploymentTypeIds.length > 0) {
                filteredApplications = filteredApplications.filter((cj) => cj.job.employmentType && validEmploymentTypeIds.includes(cj.job.employmentType.id));
            }
            return {
                id: candidate.id,
                firstName: candidate.firstName,
                lastName: candidate.lastName,
                email: candidate.email,
                phone: candidate.phone,
                createdAt: candidate.createdAt,
                updatedAt: candidate.updatedAt,
                // Job applications summary (filtered)
                totalApplications: filteredApplications.length,
                // Job applications details (filtered)
                applications: filteredApplications.map((cj) => ({
                    id: cj.id,
                    status: cj.currentStatus?.status || 'UNKNOWN',
                    currentStatus: cj.currentStatus,
                    testLink: cj.testLink,
                    testSentAt: cj.testSentAt,
                    testCompletedAt: cj.testCompletedAt,
                    createdAt: cj.createdAt,
                    updatedAt: cj.updatedAt,
                    // Job info
                    job: {
                        id: cj.job.id,
                        jobId: cj.job.jobId,
                        description: cj.job.description,
                        jobSummary: cj.job.jobSummary,
                        isTestRequired: cj.job.isTestRequired,
                        jobRole: cj.job.jobRole,
                        customer: {
                            id: cj.job.customer?.id,
                            name: cj.job.customer?.name
                        },
                        projects: (() => {
                            // Get projects assigned to this job
                            let projectsToShow = cj.job.jobProjects?.map((jp) => jp.project) || [];
                            // Filter projects based on selected projectIds if any filter is applied
                            if (validProjectIds.length > 0) {
                                projectsToShow = projectsToShow.filter((project) => validProjectIds.includes(project.id));
                            }
                            return projectsToShow;
                        })(),
                        jobType: cj.job.jobType,
                        country: cj.job.country,
                        employmentType: cj.job.employmentType,
                        currentStatus: cj.job.currentStatus,
                        salary: cj.job.jobDetails ? {
                            minSalary: cj.job.jobDetails.minSalary,
                            maxSalary: cj.job.jobDetails.maxSalary,
                        } : null
                    },
                    // Resumes removed as requested
                    // Test reports
                    testReports: cj.testReports
                }))
            };
        });
        const totalPages = Math.ceil(totalCount / limitNum);
        (0, response_1.successResponse)(res, {
            totalRecords: totalCount,
            page: pageNum,
            pageSize: limitNum,
            totalPages,
            results
        }, 'Candidate reports fetched successfully');
        return;
    }
    catch (error) {
        console.error('Error in getAllCandidates:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to fetch candidate data', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.getAllCandidates = getAllCandidates;
// Export candidates to CSV
const exportCandidateCsv = async (req, res) => {
    try {
        // Extract parameters from query string
        const { search, customerIds = [], statuses = [], projectIds = [], workTypeIds = [], jobRoleIds = [], countryIds = [], employmentTypeIds = [], qualificationIds = [], skillIds = [], skillLevelIds = [], minSalary, maxSalary, isTestRequired } = req.query;
        // Build where clause for candidates (similar to getAllCandidates)
        const whereClause = {
            isActive: true
        };
        // Enhanced Search with multiple terms and full name support
        if (search) {
            const searchTerms = Array.isArray(search)
                ? search.filter(term => term && typeof term === 'string' && term.trim().length > 0)
                : typeof search === 'string' && search.trim() ? [search.trim()] : [];
            if (searchTerms.length > 0) {
                whereClause.OR = searchTerms.map(searchTerm => {
                    const searchConditions = [
                        // Individual field searches
                        { firstName: { contains: searchTerm, mode: 'insensitive' } },
                        { lastName: { contains: searchTerm, mode: 'insensitive' } },
                        { email: { contains: searchTerm, mode: 'insensitive' } },
                        { phone: { contains: searchTerm, mode: 'insensitive' } }
                    ];
                    // Full name search - split search term into words and match firstName + lastName
                    const words = searchTerm.trim().split(/\s+/).filter((word) => word.length > 0);
                    if (words.length >= 2) {
                        // For multi-word searches, try different combinations
                        for (let i = 0; i < words.length; i++) {
                            for (let j = i + 1; j < words.length; j++) {
                                const firstName = words[i];
                                const lastName = words[j];
                                // Match firstName in firstName field AND lastName in lastName field
                                searchConditions.push({
                                    AND: [
                                        { firstName: { contains: firstName, mode: 'insensitive' } },
                                        { lastName: { contains: lastName, mode: 'insensitive' } }
                                    ]
                                });
                                // Also try reverse order (lastName in firstName field AND firstName in lastName field)
                                searchConditions.push({
                                    AND: [
                                        { firstName: { contains: lastName, mode: 'insensitive' } },
                                        { lastName: { contains: firstName, mode: 'insensitive' } }
                                    ]
                                });
                            }
                        }
                    }
                    // Search through job applications
                    searchConditions.push({
                        candidateJobs: {
                            some: {
                                job: {
                                    OR: [
                                        { jobId: { contains: searchTerm, mode: 'insensitive' } },
                                        { description: { contains: searchTerm, mode: 'insensitive' } },
                                        { jobSummary: { contains: searchTerm, mode: 'insensitive' } },
                                        { jobRole: { name: { contains: searchTerm, mode: 'insensitive' } } },
                                        { jobType: { name: { contains: searchTerm, mode: 'insensitive' } } },
                                        { country: { name: { contains: searchTerm, mode: 'insensitive' } } },
                                        { customer: { name: { contains: searchTerm, mode: 'insensitive' } } },
                                        { employmentType: { name: { contains: searchTerm, mode: 'insensitive' } } },
                                    ]
                                }
                            }
                        }
                    });
                    return { OR: searchConditions };
                });
            }
        }
        // Build candidateJob filters (similar to getAllCandidates)
        const candidateJobFilters = {};
        // Customer filter
        const validCustomerIds = Array.isArray(customerIds)
            ? customerIds.filter(id => id && typeof id === 'string')
            : [];
        if (validCustomerIds.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                customerId: { in: validCustomerIds }
            };
        }
        // Project filter (through customer.projects)
        const validProjectIds = Array.isArray(projectIds)
            ? projectIds.filter(id => id && typeof id === 'string')
            : [];
        if (validProjectIds.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                customer: {
                    ...candidateJobFilters.job?.customer,
                    projects: {
                        some: {
                            id: { in: validProjectIds }
                        }
                    }
                }
            };
        }
        // WorkType filter (jobType) - filter by job type names instead of IDs
        const validWorkTypeNames = Array.isArray(workTypeIds)
            ? workTypeIds.filter(name => name && typeof name === 'string')
            : [];
        if (validWorkTypeNames.length > 0) {
            candidateJobFilters.job = {
                ...candidateJobFilters.job,
                jobType: {
                    name: { in: validWorkTypeNames }
                }
            };
        }
        // Status filter (using CandidateJobStatusValue enum)
        const validStatuses = Array.isArray(statuses)
            ? statuses.filter(s => [
                'APPLIED', 'TEST_SENT', 'TEST_COMPLETED', 'TEST_PASSED', 'TEST_FAILED',
                'HIRED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'REJECTED',
                'ON_HOLD', 'CLOSED'
            ].includes(s))
            : [];
        if (validStatuses.length > 0) {
            candidateJobFilters.currentStatus = {
                status: { in: validStatuses }
            };
        }
        // Apply candidateJob filters if any exist
        if (Object.keys(candidateJobFilters).length > 0) {
            whereClause.candidateJobs = {
                some: candidateJobFilters
            };
        }
        // Fetch all candidates for CSV export (no pagination)
        const candidates = await db_1.prisma.candidate.findMany({
            where: whereClause,
            select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
                createdAt: true,
                candidateJobs: {
                    select: {
                        id: true,
                        testLink: true,
                        testSentAt: true,
                        testCompletedAt: true,
                        createdAt: true,
                        currentStatus: {
                            select: {
                                status: true
                            }
                        },
                        job: {
                            select: {
                                jobId: true,
                                description: true,
                                jobSummary: true,
                                isTestRequired: true,
                                jobRole: {
                                    select: {
                                        name: true
                                    }
                                },
                                customer: {
                                    select: {
                                        name: true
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
                                },
                                jobType: {
                                    select: {
                                        name: true
                                    }
                                },
                                country: {
                                    select: {
                                        name: true,
                                        currency: true,
                                        currencySymbol: true
                                    }
                                },
                                employmentType: {
                                    select: {
                                        name: true
                                    }
                                },
                                currentStatus: {
                                    select: {
                                        status: true
                                    }
                                },
                                jobDetails: {
                                    select: {
                                        minSalary: true,
                                        maxSalary: true
                                    }
                                }
                            }
                        },
                        testReports: {
                            select: {
                                score: true,
                                passed: true,
                                createdAt: true
                            }
                        }
                    }
                }
            },
            orderBy: [
                { createdAt: 'desc' },
                { firstName: 'asc' },
                { lastName: 'asc' }
            ]
        });
        // Transform data for CSV
        const csvData = candidates.map(candidate => {
            const primaryApplication = candidate.candidateJobs[0]; // Get first application
            const job = primaryApplication?.job;
            const testReport = primaryApplication?.testReports || null; // Get test report (single object)
            return {
                'Candidate ID': candidate.id,
                'First Name': candidate.firstName,
                'Last Name': candidate.lastName,
                'Email': candidate.email,
                'Phone': candidate.phone ? `="${candidate.phone}"` : '',
                'Job ID': job?.jobId || '',
                'Job Description': job?.description || '',
                'Job Summary': job?.jobSummary || '',
                'Job Role': job?.jobRole?.name || '',
                'Customer': job?.customer?.name || '',
                'Projects': (() => {
                    // Get projects assigned to this job
                    let projectsToShow = job?.jobProjects?.map((jp) => jp.project) || [];
                    // Filter projects based on selected projectIds if any filter is applied
                    if (validProjectIds.length > 0) {
                        projectsToShow = projectsToShow.filter((project) => validProjectIds.includes(project.id));
                    }
                    return projectsToShow.map((p) => p.name).join(', ');
                })(),
                'Work Type': job?.jobType?.name || '',
                'Country': job?.country?.name || '',
                'Employment Type': job?.employmentType?.name || '',
                'Min Salary': job?.jobDetails?.minSalary || '',
                'Max Salary': job?.jobDetails?.maxSalary || '',
                'Currency': job?.country?.currency || '',
                'Currency Symbol': job?.country?.currencySymbol || '',
                'Application Status': primaryApplication?.currentStatus?.status || '',
                'Job Status': job?.currentStatus?.status || '',
                'Test Required': job?.isTestRequired ? 'Yes' : 'No',
                'Test Link': primaryApplication?.testLink || '',
                'Test Sent At': primaryApplication?.testSentAt || '',
                'Test Completed At': primaryApplication?.testCompletedAt || '',
                'Test Score': testReport?.score || '',
                'Test Passed': testReport?.passed ? 'Yes' : 'No',
                'Test Report Date': testReport?.createdAt || '',
                'Application Date': primaryApplication?.createdAt || '',
                'Candidate Created At': candidate.createdAt
            };
        });
        // Set CSV headers with UTF-8 BOM for better Excel compatibility
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="candidates-export-${new Date().toISOString().split('T')[0]}.csv"`);
        // Convert to CSV format
        if (csvData.length === 0) {
            res.status(statusCodes_1.HTTP_STATUS.OK).send('No data found');
            return;
        }
        // Get headers from first row
        const headers = Object.keys(csvData[0]);
        // Function to calculate optimal column width based on content
        const calculateColumnWidths = () => {
            const columnWidths = {};
            // Initialize with header lengths
            headers.forEach(header => {
                columnWidths[header] = header.length;
            });
            // Check data lengths
            csvData.forEach(row => {
                headers.forEach(header => {
                    const value = row[header];
                    const valueLength = value ? value.toString().length : 0;
                    if (valueLength > columnWidths[header]) {
                        columnWidths[header] = valueLength;
                    }
                });
            });
            return columnWidths;
        };
        const columnWidths = calculateColumnWidths();
        // Create CSV content with optimized spacing and hyperlinks
        const csvContent = [
            headers.join(','),
            ...csvData.map(row => headers.map(header => {
                const value = row[header];
                // Handle phone numbers with special formatting
                if (header === 'Phone' && typeof value === 'string' && value.startsWith('=')) {
                    return value; // Don't wrap phone numbers that are already formatted for Excel
                }
                // Handle Test Links - add HYPERLINK formula for Excel recognition
                if (header === 'Test Link' && value && typeof value === 'string' && value.startsWith('http')) {
                    return `"=HYPERLINK(""${value}"",""${value}"")"`;
                }
                // Escape commas and quotes in CSV
                if (typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))) {
                    return `"${value.replace(/"/g, '""')}"`;
                }
                return value || '';
            }).join(','))
        ].join('\n');
        // Add UTF-8 BOM for proper Excel encoding and send CSV
        res.status(statusCodes_1.HTTP_STATUS.OK).send('\uFEFF' + csvContent);
        return;
    }
    catch (error) {
        console.error('Error in exportCandidateCsv:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to export candidate data', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.exportCandidateCsv = exportCandidateCsv;
