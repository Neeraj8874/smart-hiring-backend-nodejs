"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.exportJobCsv = exports.getJobReports = void 0;
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
const json2csv_1 = require("json2csv");
const db_1 = require("../../../config/db");
// Helper function to format dates consistently as DD/MM/YYYY
const formatDateConsistent = (date) => {
    const d = new Date(date);
    const day = d.getDate().toString().padStart(2, '0');
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
};
// Helper function to return empty string for missing values (for string fields - left aligned)
const getValueOrEmpty = (value) => {
    if (value === null || value === undefined || value === '' || (typeof value === 'string' && value.trim() === '')) {
        return '';
    }
    return value.toString();
};
// Helper function to return empty string for missing numeric values (right aligned)
const getNumericValueOrEmpty = (value) => {
    if (value === null || value === undefined || value === '' || (typeof value === 'string' && value.trim() === '')) {
        return ''; // Empty cell for missing numeric data
    }
    return `="${value.toString()}"`; // Right-aligned numeric values
};
const getJobReports = async (req, res) => {
    try {
        // Extract parameters from query string (GET) or body (POST)
        const params = req.method === 'GET' ? req.query : req.body;
        const { type, search, 
        // Multi-filter parameters (arrays)
        jobRoleIds = [], customerIds = [], jobTypeIds = [], projectIds = [], statuses = [], countryIds = [], employmentTypeIds = [], qualificationIds = [], skillIds = [], skillLevelIds = [], 
        // Additional filters
        minSalary, maxSalary, isTestRequired, page = 1, limit = 10 } = params;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 10;
        const offset = (pageNum - 1) * limitNum;
        // Build where clause for jobs
        const whereClause = {
            isActive: true
        };
        // Enhanced Search with multiple terms
        if (search) {
            const searchTerms = Array.isArray(search)
                ? search.filter(term => term && typeof term === 'string' && term.trim().length > 0)
                : typeof search === 'string' && search.trim() ? [search.trim()] : [];
            if (searchTerms.length > 0) {
                whereClause.OR = searchTerms.map(searchTerm => ({
                    OR: [
                        { jobId: { contains: searchTerm, mode: 'insensitive' } },
                        { description: { contains: searchTerm, mode: 'insensitive' } },
                        { jobSummary: { contains: searchTerm, mode: 'insensitive' } },
                        { jobRole: { name: { contains: searchTerm, mode: 'insensitive' } } },
                        { jobType: { name: { contains: searchTerm, mode: 'insensitive' } } },
                        { country: { name: { contains: searchTerm, mode: 'insensitive' } } },
                        { customer: { name: { contains: searchTerm, mode: 'insensitive' } } },
                        { employmentType: { name: { contains: searchTerm, mode: 'insensitive' } } },
                        // Search through customer projects
                        {
                            customer: {
                                projects: {
                                    some: {
                                        name: { contains: searchTerm, mode: 'insensitive' }
                                    }
                                }
                            }
                        },
                        // Search through skills
                        {
                            jobSkills: {
                                some: {
                                    isActive: true,
                                    skill: {
                                        name: { contains: searchTerm, mode: 'insensitive' }
                                    }
                                }
                            }
                        },
                        // Search through qualifications
                        {
                            jobDetails: {
                                jobDetailQualifications: {
                                    some: {
                                        isActive: true,
                                        qualification: {
                                            name: { contains: searchTerm, mode: 'insensitive' }
                                        }
                                    }
                                }
                            }
                        },
                        // Search by status
                        ...(Object.values(['DRAFT', 'OPEN', 'CLOSED', 'REOPEN']).includes(searchTerm.toUpperCase()) ? [{
                                currentStatus: {
                                    status: searchTerm.toUpperCase()
                                }
                            }] : [])
                    ]
                }));
            }
        }
        // 🎯 Multi-select filters with proper array handling
        const arrayFilters = [
            { field: 'jobRoleId', values: jobRoleIds },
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
        // Job Type filter - filter by name instead of ID
        const validJobTypeNames = Array.isArray(jobTypeIds)
            ? jobTypeIds.filter(name => name && typeof name === 'string')
            : [];
        if (validJobTypeNames.length > 0) {
            whereClause.jobType = {
                name: { in: validJobTypeNames }
            };
        }
        // Status filter (using currentStatus relation)
        const validStatuses = Array.isArray(statuses)
            ? statuses.filter(s => ['DRAFT', 'OPEN', 'CLOSED', 'REOPEN'].includes(s))
            : [];
        if (validStatuses.length > 0) {
            whereClause.currentStatus = {
                status: { in: validStatuses }
            };
        }
        // Project filter (through customer.projects)
        const validProjectIds = Array.isArray(projectIds)
            ? projectIds.filter(id => id && typeof id === 'string')
            : [];
        if (validProjectIds.length > 0) {
            // If customer filter already exists, combine them with AND
            if (whereClause.customerId) {
                whereClause.AND = whereClause.AND || [];
                whereClause.AND.push({
                    customer: {
                        projects: {
                            some: {
                                id: { in: validProjectIds }
                            }
                        }
                    }
                });
            }
            else {
                // No existing customer filter, set customer relation directly
                whereClause.customer = {
                    projects: {
                        some: {
                            id: { in: validProjectIds }
                        }
                    }
                };
            }
        }
        // Skills filter
        const validSkillIds = Array.isArray(skillIds)
            ? skillIds.filter(id => id && typeof id === 'string')
            : [];
        if (validSkillIds.length > 0) {
            whereClause.jobSkills = {
                ...whereClause.jobSkills,
                some: {
                    isActive: true,
                    skillId: { in: validSkillIds }
                }
            };
        }
        // Skill Level filter
        const validSkillLevelIds = Array.isArray(skillLevelIds)
            ? skillLevelIds.filter(id => id && typeof id === 'string')
            : [];
        if (validSkillLevelIds.length > 0) {
            whereClause.jobSkills = {
                ...whereClause.jobSkills,
                some: {
                    ...whereClause.jobSkills?.some,
                    isActive: true,
                    skillLevelId: { in: validSkillLevelIds }
                }
            };
        }
        // Qualifications filter
        const validQualificationIds = Array.isArray(qualificationIds)
            ? qualificationIds.filter(id => id && typeof id === 'string')
            : [];
        if (validQualificationIds.length > 0) {
            whereClause.jobDetails = {
                ...whereClause.jobDetails,
                jobDetailQualifications: {
                    some: {
                        isActive: true,
                        qualificationId: { in: validQualificationIds }
                    }
                }
            };
        }
        // Salary range filter
        if (minSalary || maxSalary) {
            whereClause.jobDetails = {
                ...whereClause.jobDetails,
                AND: whereClause.jobDetails?.AND || []
            };
            if (minSalary) {
                whereClause.jobDetails.AND.push({
                    minSalary: { gte: parseInt(minSalary) }
                });
            }
            if (maxSalary) {
                whereClause.jobDetails.AND.push({
                    maxSalary: { lte: parseInt(maxSalary) }
                });
            }
        }
        // Boolean filters
        if (typeof isTestRequired === 'boolean') {
            whereClause.isTestRequired = isTestRequired;
        }
        else if (isTestRequired !== undefined) {
            whereClause.isTestRequired = isTestRequired === 'true';
        }
        // Fetch jobs with all related data
        let jobs, totalCount;
        try {
            [jobs, totalCount] = await Promise.all([
                db_1.prisma.job.findMany({
                    where: whereClause,
                    select: {
                        id: true,
                        jobId: true,
                        description: true,
                        descriptionUrl: true,
                        jobSummary: true,
                        isTestRequired: true,
                        isActive: true,
                        createdAt: true,
                        updatedAt: true,
                        totalPositions: true,
                        // Related entities
                        jobRole: {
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
                        jobType: {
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
                        employmentType: {
                            select: {
                                id: true,
                                name: true
                            }
                        },
                        currentStatus: {
                            select: {
                                id: true,
                                status: true,
                                createdAt: true
                            }
                        },
                        // Job details
                        jobDetails: {
                            select: {
                                minSalary: true,
                                maxSalary: true,
                                jobDetailQualifications: {
                                    select: {
                                        qualification: {
                                            select: {
                                                id: true,
                                                name: true
                                            }
                                        }
                                    }
                                }
                            }
                        },
                        // Job skills
                        jobSkills: {
                            select: {
                                type: true,
                                skill: {
                                    select: {
                                        id: true,
                                        name: true
                                    }
                                },
                                skillLevel: {
                                    select: {
                                        id: true,
                                        name: true,
                                        minExp: true,
                                        maxExp: true
                                    }
                                }
                            }
                        },
                        // Candidate applications count
                        _count: {
                            select: {
                                candidateJobs: true
                            }
                        }
                    },
                    orderBy: [
                        { createdAt: 'desc' },
                        { jobId: 'asc' }
                    ],
                    skip: offset,
                    take: limitNum
                }),
                db_1.prisma.job.count({ where: whereClause })
            ]);
        }
        catch (queryError) {
            console.error('Database query error:', queryError);
            (0, response_1.errorResponse)(res, {}, queryError, 'Failed to fetch job data from database', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            return;
        }
        // Transform the data for better readability
        const results = jobs.map(job => {
            // Filter projects based on selected projectIds
            let filteredCustomer = job.customer;
            if (validProjectIds.length > 0 && job.jobProjects) {
                const filteredProjects = job.jobProjects
                    .map((jp) => jp.project)
                    .filter((project) => validProjectIds.includes(project.id));
                filteredCustomer = {
                    ...job.customer,
                    projects: filteredProjects
                };
            }
            return {
                id: job.id,
                jobId: job.jobId,
                description: job.description,
                descriptionUrl: job.descriptionUrl,
                jobSummary: job.jobSummary,
                isTestRequired: job.isTestRequired,
                createdAt: job.createdAt,
                updatedAt: job.updatedAt,
                totalPositions: job.totalPositions,
                // Job status (Active/Not Active)
                status: job.isActive ? "Active" : "Not Active",
                // Basic info
                jobRole: job.jobRole,
                country: job.country,
                jobType: job.jobType,
                customer: {
                    id: filteredCustomer?.id,
                    name: filteredCustomer?.name
                },
                projects: (() => {
                    // Get projects assigned to this job
                    let projectsToShow = job.jobProjects?.map((jp) => jp.project) || [];
                    // Filter projects based on selected projectIds if any filter is applied
                    if (validProjectIds.length > 0) {
                        projectsToShow = projectsToShow.filter((project) => validProjectIds.includes(project.id));
                    }
                    return projectsToShow;
                })(),
                employmentType: job.employmentType,
                currentStatus: job.currentStatus,
                // Details
                salary: job.jobDetails ? {
                    minSalary: job.jobDetails.minSalary,
                    maxSalary: job.jobDetails.maxSalary,
                } : null,
                qualifications: job.jobDetails?.jobDetailQualifications.map(q => q.qualification) || [],
                // Skills
                skills: job.jobSkills.map(js => ({
                    type: js.type,
                    skill: js.skill,
                    skillLevel: js.skillLevel
                })),
                // Statistics
                totalApplied: job._count.candidateJobs
            };
        });
        const totalPages = Math.ceil(totalCount / limitNum);
        (0, response_1.successResponse)(res, {
            totalRecords: totalCount,
            page: pageNum,
            pageSize: limitNum,
            totalPages,
            results
        });
        return;
    }
    catch (error) {
        console.error('Error in getJobReports:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to fetch job reports', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.getJobReports = getJobReports;
// Export Jobs to CSV
const exportJobCsv = async (req, res) => {
    try {
        const { search = '', jobRoleId, jobTypeId, countryId, customerId, status, skillIds, employmentTypeId, minSalary, maxSalary, qualificationIds, isTestRequired, isActive = 'true', projectIds = [] } = req.query;
        // Build where clause similar to getJobReports for consistency
        const whereClause = {
            isActive: isActive === 'true'
        };
        // Apply search filter
        if (search) {
            const searchTerm = search;
            const searchConditions = [
                // Search by Job Role
                { jobRole: { name: { contains: searchTerm, mode: 'insensitive' } } },
                // Search by Job Type
                { jobType: { name: { contains: searchTerm, mode: 'insensitive' } } },
                // Search by Customer
                { customer: { name: { contains: searchTerm, mode: 'insensitive' } } },
                // Search by Project (through customer.projects)
                {
                    customer: {
                        projects: {
                            some: {
                                name: { contains: searchTerm, mode: 'insensitive' }
                            }
                        }
                    }
                }
            ];
            // Only add status search if the search term matches a valid enum value
            const validStatuses = ['DRAFT', 'OPEN', 'CLOSED', 'REOPEN'];
            if (validStatuses.includes(searchTerm.toUpperCase())) {
                searchConditions.push({ currentStatus: { status: searchTerm.toUpperCase() } });
            }
            whereClause.OR = searchConditions;
        }
        // Apply other filters
        if (jobRoleId)
            whereClause.jobRoleId = jobRoleId;
        if (jobTypeId)
            whereClause.jobTypeId = jobTypeId;
        if (countryId)
            whereClause.countryId = countryId;
        if (customerId)
            whereClause.customerId = customerId;
        if (employmentTypeId)
            whereClause.employmentTypeId = employmentTypeId;
        if (isTestRequired !== undefined)
            whereClause.isTestRequired = isTestRequired === 'true';
        if (status) {
            whereClause.currentStatus = {
                status: status
            };
        }
        // Project filter (through customer.projects)
        const validProjectIds = Array.isArray(projectIds)
            ? projectIds.filter(id => id && typeof id === 'string')
            : [];
        if (validProjectIds.length > 0) {
            // If customer filter already exists, combine them with AND
            if (whereClause.customerId) {
                whereClause.AND = whereClause.AND || [];
                whereClause.AND.push({
                    customer: {
                        projects: {
                            some: {
                                id: { in: validProjectIds }
                            }
                        }
                    }
                });
            }
            else {
                // No existing customer filter, set customer relation directly
                whereClause.customer = {
                    projects: {
                        some: {
                            id: { in: validProjectIds }
                        }
                    }
                };
            }
        }
        // Skills filter
        if (skillIds) {
            const skillIdArray = skillIds.split(',').map(id => id.trim());
            whereClause.jobSkills = {
                some: {
                    isActive: true,
                    skillId: { in: skillIdArray }
                }
            };
        }
        // Salary range filter
        if (minSalary || maxSalary) {
            whereClause.jobDetails = {};
            if (minSalary)
                whereClause.jobDetails.minSalary = { gte: parseInt(minSalary) };
            if (maxSalary)
                whereClause.jobDetails.maxSalary = { lte: parseInt(maxSalary) };
        }
        // Qualifications filter
        if (qualificationIds) {
            const qualificationIdArray = qualificationIds.split(',').map(id => id.trim());
            whereClause.jobDetails = {
                ...whereClause.jobDetails,
                jobDetailQualifications: {
                    some: {
                        isActive: true,
                        qualificationId: { in: qualificationIdArray }
                    }
                }
            };
        }
        // Fetch jobs with all related data for CSV export
        const jobs = await db_1.prisma.job.findMany({
            where: whereClause,
            include: {
                jobRole: {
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
                jobType: {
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
                employmentType: {
                    select: {
                        id: true,
                        name: true
                    }
                },
                currentStatus: {
                    select: {
                        id: true,
                        status: true,
                        createdAt: true
                    }
                },
                jobDetails: {
                    select: {
                        minSalary: true,
                        maxSalary: true,
                        jobDetailQualifications: {
                            select: {
                                qualification: {
                                    select: {
                                        id: true,
                                        name: true
                                    }
                                }
                            }
                        }
                    }
                },
                jobSkills: {
                    select: {
                        type: true,
                        skill: {
                            select: {
                                id: true,
                                name: true
                            }
                        },
                        skillLevel: {
                            select: {
                                id: true,
                                name: true,
                                minExp: true,
                                maxExp: true
                            }
                        }
                    }
                },
                _count: {
                    select: {
                        candidateJobs: true
                    }
                }
            },
            orderBy: [
                { createdAt: 'desc' },
                { jobId: 'asc' }
            ]
        });
        // Transform data for CSV export - Comprehensive Job Reports
        const csvData = jobs.map((job) => {
            // Get project names - filter based on selected projectIds
            let projectsToShow = job.jobProjects?.map((jp) => jp.project) || [];
            if (validProjectIds.length > 0) {
                projectsToShow = projectsToShow.filter((project) => validProjectIds.includes(project.id));
            }
            const projectNames = projectsToShow
                ?.map((project) => project.name)
                ?.join(', ') || '';
            // Get qualification names
            const qualificationNames = job.jobDetails?.jobDetailQualifications
                ?.map((q) => q.qualification.name)
                ?.join(', ') || '';
            // Get primary skills
            const primarySkills = job.jobSkills
                ?.filter((js) => js.type === 'PRIMARY')
                ?.map((js) => js.skill.name)
                ?.join(', ') || '';
            // Get secondary skills
            const secondarySkills = job.jobSkills
                ?.filter((js) => js.type === 'SECONDARY')
                ?.map((js) => js.skill.name)
                ?.join(', ') || '';
            return {
                // Comprehensive columns for Job Reports CSV
                jobId: getValueOrEmpty(job.jobId), // String - left aligned
                jobRole: getValueOrEmpty(job.jobRole?.name), // String - left aligned
                jobType: getValueOrEmpty(job.jobType?.name), // String - left aligned
                country: getValueOrEmpty(job.country?.name), // String - left aligned
                customer: getValueOrEmpty(job.customer?.name), // String - left aligned
                projects: projectNames, // String - left aligned
                employmentType: getValueOrEmpty(job.employmentType?.name), // String - left aligned
                currentStatus: getValueOrEmpty(job.currentStatus?.status), // String - left aligned
                totalPositions: job.totalPositions ? `="${job.totalPositions}"` : '', // Numeric - right aligned
                totalApplied: job._count.candidateJobs ? `="${job._count.candidateJobs}"` : '', // Numeric - right aligned
                openPositions: `="${Math.max(0, (job.totalPositions || 0) - job._count.candidateJobs)}"`, // Numeric - right aligned
                testRequired: job.isTestRequired ? 'Yes' : 'No', // String - left aligned
                status: job.isActive ? 'Active' : 'Inactive', // String - left aligned
                minSalary: getNumericValueOrEmpty(job.jobDetails?.minSalary), // Numeric - right aligned
                maxSalary: getNumericValueOrEmpty(job.jobDetails?.maxSalary), // Numeric - right aligned
                currency: getValueOrEmpty(job.country?.currency), // String - left aligned
                currencySymbol: getValueOrEmpty(job.country?.currencySymbol), // String - left aligned
                jobSummary: getValueOrEmpty(job.jobSummary), // String - left aligned
                qualifications: qualificationNames, // String - left aligned
                primarySkills: primarySkills, // String - left aligned
                secondarySkills: secondarySkills, // String - left aligned
                createdDate: job.createdAt ? `="${formatDateConsistent(job.createdAt)}"` : '', // Date as text - right aligned
                updatedDate: job.updatedAt ? `="${formatDateConsistent(job.updatedAt)}"` : '' // Date as text - right aligned
            };
        });
        // Define CSV fields/columns - Comprehensive Job Reports
        const fields = [
            { label: 'Job ID', value: 'jobId' },
            { label: 'Job Role', value: 'jobRole' },
            { label: 'Job Type', value: 'jobType' },
            { label: 'Country', value: 'country' },
            { label: 'Customer', value: 'customer' },
            { label: 'Projects', value: 'projects' },
            { label: 'Employment Type', value: 'employmentType' },
            { label: 'Current Status', value: 'currentStatus' },
            { label: 'Total Positions', value: 'totalPositions' },
            { label: 'Open Positions', value: 'openPositions' },
            { label: 'Total Applied', value: 'totalApplied' },
            { label: 'Test Required', value: 'testRequired' },
            { label: 'Status', value: 'status' },
            { label: 'Min Salary', value: 'minSalary' },
            { label: 'Max Salary', value: 'maxSalary' },
            { label: 'Currency', value: 'currency' },
            { label: 'Currency Symbol', value: 'currencySymbol' },
            { label: 'Job Summary', value: 'jobSummary' },
            { label: 'Qualifications', value: 'qualifications' },
            { label: 'Primary Skills', value: 'primarySkills' },
            { label: 'Secondary Skills', value: 'secondarySkills' },
            { label: 'Created Date', value: 'createdDate' },
            { label: 'Updated Date', value: 'updatedDate' }
        ];
        // Generate CSV using json2csv Parser
        const parser = new json2csv_1.Parser({ fields });
        const csv = parser.parse(csvData);
        // Generate filename with timestamp
        const timestamp = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
        const filename = `jobs_export_${timestamp}.csv`;
        // Set response headers
        res.header('Content-Type', 'text/csv; charset=utf-8');
        res.header('Content-Disposition', `attachment; filename="${filename}"`);
        // Add BOM for proper Excel encoding
        res.send('\uFEFF' + csv);
    }
    catch (error) {
        (0, response_1.errorResponse)(res, error, 'CSV export failed');
        return;
    }
};
exports.exportJobCsv = exportJobCsv;
