"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cleanupJobsAndCandidatesWithTransaction = exports.cleanupJobsAndCandidates = exports.getAnalytics = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const S3UploadService_1 = require("../../../services/S3UploadService");
const getAnalytics = async (req, res) => {
    try {
        const responseData = {
            summary: {},
            jobsDistribution: {},
            candidateDistribution: {},
            topSkillsInDemand: {},
            recentCandidates: {},
            recentJobPostings: {},
            jobOpeningsDistribution: {},
            hiringTrends: {},
            avgTimeToHire: 0,
            successRate: 0,
        };
        // ---------------- SUMMARY ---------------- //
        const [totalJobs, activeJobs, draftJobs, closedJobs, totalCandidates, totalProjects, totalJobRoles, totalJobTypes, totalCountries, jobsWithoutCandidates,] = await Promise.all([
            db_1.prisma.job.count(),
            db_1.prisma.job.count({ where: { currentStatus: { status: "OPEN" } } }),
            db_1.prisma.job.count({ where: { currentStatus: { status: "DRAFT" } } }),
            db_1.prisma.job.count({ where: { currentStatus: { status: "CLOSED" } } }),
            db_1.prisma.candidate.count(),
            db_1.prisma.customer.count({ where: { isActive: true } }),
            db_1.prisma.jobRole.count({ where: { isActive: true } }),
            db_1.prisma.jobType.count({ where: { isActive: true } }),
            db_1.prisma.country.count({ where: { isActive: true } }),
            db_1.prisma.job.count({
                where: {
                    candidateJobs: { none: { isActive: true } },
                },
            }),
        ]);
        responseData.summary = {
            totalJobs,
            activeJobs,
            draftJobs,
            closedJobs,
            totalCandidates,
            jobsWithoutCandidates,
            totalProjects,
            totalJobRole: totalJobRoles,
            totalJobType: totalJobTypes,
            totalCountries,
        };
        // ---------------- JOBS DISTRIBUTION ---------------- //
        const customersWithJobs = await db_1.prisma.customer.findMany({
            where: { isActive: true },
            select: {
                id: true,
                name: true,
                jobs: {
                    where: { isActive: true },
                    select: {
                        id: true,
                        jobRole: { select: { name: true } },
                        isTestRequired: true,
                    },
                },
            },
        });
        responseData.jobsDistribution = {
            customerJobs: customersWithJobs
                .filter((p) => p.jobs.length > 0)
                .map((customer) => ({
                customerName: customer.name,
                jobs: customer.jobs.map((job) => ({
                    jobId: job.id,
                    jobRole: job.jobRole.name,
                    hasTestRequired: job.isTestRequired,
                })),
            }))
                .sort((a, b) => b.jobs.length - a.jobs.length),
        };
        // ---------------- CANDIDATE DISTRIBUTION ---------------- //
        const jobRoles = await db_1.prisma.jobRole.findMany({
            where: { isActive: true },
            select: {
                id: true,
                name: true,
                jobs: {
                    where: { isActive: true },
                    select: {
                        candidateJobs: { where: { isActive: true }, select: { id: true } },
                    },
                },
            },
        });
        responseData.candidateDistribution = {
            byJobRole: jobRoles
                .map((r) => ({
                jobRoleId: r.id,
                jobRoleName: r.name,
                candidateCount: r.jobs.reduce((sum, j) => sum + j.candidateJobs.length, 0),
            })).filter((role) => role.candidateCount > 0)
                .sort((a, b) => b.candidateCount - a.candidateCount),
        };
        // ---------------- TOP SKILLS IN DEMAND ---------------- //
        const skillsWithCount = await db_1.prisma.skill.findMany({
            where: { isActive: true },
            select: {
                id: true,
                name: true,
                jobs: {
                    where: {
                        isActive: true,
                        job: { isActive: true },
                    },
                    select: {
                        id: true,
                    },
                },
            },
        });
        const topSkillsData = skillsWithCount
            .map((skill) => ({
            skillId: skill.id,
            skillName: skill.name,
            totalUsage: skill.jobs.length,
        }))
            .filter((skill) => skill.totalUsage > 0)
            .sort((a, b) => b.totalUsage - a.totalUsage)
            .slice(0, 5);
        responseData.topSkillsInDemand = {
            skills: topSkillsData,
        };
        // ---------------- RECENT CANDIDATES (TOP 5 HIRED) ---------------- //
        const hiredCandidates = await db_1.prisma.candidateJob.findMany({
            where: {
                isActive: true,
                currentStatus: {
                    status: "OFFER_ACCEPTED",
                },
            },
            include: {
                candidate: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                        phone: true,
                    },
                },
                job: {
                    select: {
                        id: true,
                        jobRole: {
                            select: {
                                name: true,
                            },
                        },
                    },
                },
                currentStatus: {
                    select: {
                        status: true,
                        createdAt: true,
                    },
                },
            },
            orderBy: {
                currentStatus: {
                    createdAt: "asc", // Ascending order (oldest hired first)
                },
            },
            take: 5, // Top 5 hired candidates
        });
        responseData.recentCandidates = {
            candidates: hiredCandidates.map((candidateJob) => ({
                candidateId: candidateJob.candidate.id,
                candidateName: candidateJob.candidate.firstName && candidateJob.candidate.lastName
                    ? `${candidateJob.candidate.firstName} ${candidateJob.candidate.lastName}`
                    : "Unknown Candidate",
                email: candidateJob.candidate.email || "No email",
                phone: candidateJob.candidate.phone || "No phone",
                status: (candidateJob.currentStatus?.status || "no status").replace(/_/g, ' '),
                appliedJobId: candidateJob.job.id,
                appliedJobRole: candidateJob.job.jobRole?.name || "Unknown Role",
                appliedAt: candidateJob.currentStatus?.createdAt || candidateJob.createdAt,
            })),
        };
        // ---------------- RECENT JOB POSTINGS (TOP 5) ---------------- //
        const recentJobs = await db_1.prisma.job.findMany({
            where: { isActive: true },
            include: {
                jobRole: {
                    select: {
                        name: true,
                    },
                },
                customer: {
                    select: {
                        name: true,
                    },
                },
                country: {
                    select: {
                        name: true,
                    },
                },
                jobType: {
                    select: {
                        name: true,
                    },
                },
                currentStatus: {
                    select: {
                        status: true,
                        createdAt: true,
                    },
                },
                _count: {
                    select: {
                        candidateJobs: {
                            where: { isActive: true },
                        },
                    },
                },
            },
            orderBy: {
                createdAt: "desc", // Most recent first
            },
            take: 5, // Top 5 recent job postings
        });
        responseData.recentJobPostings = {
            jobs: recentJobs.map((job) => ({
                jobId: job.id,
                jobTitle: job.jobRole?.name || "Unknown Role",
                customerName: job.customer?.name || "Unknown Customer",
                isTestRequired: job.isTestRequired,
                location: job.country?.name || "Unknown Location",
                jobType: job.jobType?.name || "Unknown Type",
                status: job.currentStatus?.status || "Unknown Status",
                totalApplications: job._count.candidateJobs,
                postedAt: job.createdAt,
                lastUpdated: job.currentStatus?.createdAt || job.updatedAt,
            })),
        };
        // ---------------- JOB OPENINGS DISTRIBUTION ---------------- //
        const openings = await db_1.prisma.job.groupBy({
            by: ["jobTypeId"],
            _count: { id: true },
            where: { isActive: true },
        });
        // Get job type names
        const jobTypes = await db_1.prisma.jobType.findMany({
            where: { isActive: true },
            select: { id: true, name: true },
        });
        const jobTypeMap = new Map(jobTypes.map((jt) => [jt.id, jt.name]));
        const totalOpenings = openings.reduce((sum, o) => sum + o._count.id, 0);
        responseData.jobOpeningsDistribution = openings.map((o) => ({
            name: o.jobTypeId ? jobTypeMap.get(o.jobTypeId) ?? "Unknown" : "Unknown",
            totalJob: o._count.id,
            ratio: totalOpenings
                ? ((o._count.id / totalOpenings) * 100).toFixed(2) + "%"
                : "0%",
        }));
        // ---------------- HIRING TRENDS ---------------- //
        // Get all applications and hires with proper date grouping
        const [allApplications, allHires] = await Promise.all([
            db_1.prisma.candidateJob.findMany({
                where: { isActive: true },
                select: { createdAt: true },
            }),
            db_1.prisma.candidateJob.findMany({
                where: {
                    isActive: true,
                    currentStatus: { status: "OFFER_ACCEPTED" },
                },
                select: {
                    createdAt: true,
                    currentStatus: { select: { createdAt: true } },
                },
            }),
        ]);
        const monthlyTrends = {};
        // Group applications by month
        allApplications.forEach((app) => {
            const month = app.createdAt.toLocaleString("default", {
                month: "short",
                year: "numeric",
            });
            if (!monthlyTrends[month])
                monthlyTrends[month] = { applications: 0, hires: 0 };
            monthlyTrends[month].applications += 1;
        });
        // Group hires by month (use hire date, not application date)
        allHires.forEach((hire) => {
            const hireDate = hire.currentStatus?.createdAt || hire.createdAt;
            const month = hireDate.toLocaleString("default", {
                month: "short",
                year: "numeric",
            });
            if (!monthlyTrends[month])
                monthlyTrends[month] = { applications: 0, hires: 0 };
            monthlyTrends[month].hires += 1;
        });
        responseData.hiringTrends = Object.entries(monthlyTrends)
            .map(([month, data]) => ({
            month,
            applications: data.applications,
            hires: data.hires,
        }))
            .sort((a, b) => {
            // Parse month-year for proper sorting
            const [monthA, yearA] = a.month.split(" ");
            const [monthB, yearB] = b.month.split(" ");
            const dateA = new Date(`${monthA} 1, ${yearA}`);
            const dateB = new Date(`${monthB} 1, ${yearB}`);
            return dateA.getTime() - dateB.getTime();
        });
        // ---------------- AVG TIME TO HIRE ---------------- //
        // Fetch all jobs with CLOSED status from job status table
        const closedJobsWithDetails = await db_1.prisma.job.findMany({
            where: {
                isActive: true,
                currentStatus: { status: "CLOSED" }
            },
            select: {
                id: true,
                createdAt: true,
                currentStatus: {
                    select: {
                        status: true,
                        updatedAt: true, // This is the date when job became CLOSED
                    }
                }
            },
        });
        let totalDays = 0;
        let closedJobsCount = 0;
        // Iterate through each closed job
        for (const job of closedJobsWithDetails) {
            // Extract only the date part (ignore time)
            const jobCreatedDate = new Date(job.createdAt);
            const jobClosedDate = job.currentStatus?.updatedAt ? new Date(job.currentStatus.updatedAt) : null;
            if (jobClosedDate) {
                // Set time to start of day (00:00:00) for both dates
                const createdDateOnly = new Date(jobCreatedDate.getFullYear(), jobCreatedDate.getMonth(), jobCreatedDate.getDate());
                const closedDateOnly = new Date(jobClosedDate.getFullYear(), jobClosedDate.getMonth(), jobClosedDate.getDate());
                // Calculate days between dates (date only, no time)
                const timeToClose = (closedDateOnly.getTime() - createdDateOnly.getTime()) / (1000 * 60 * 60 * 24);
                // Only include positive time values
                if (timeToClose >= 0) {
                    totalDays += timeToClose;
                    closedJobsCount += 1;
                }
                else {
                    console.log(` Negative time to close (${timeToClose}), skipping`);
                }
            }
            else {
                console.log("No closed date found for this job");
            }
        }
        console.log("\n=== FINAL CALCULATION ===");
        console.log(`Total days: ${totalDays}`);
        console.log(`Closed jobs count: ${closedJobsCount}`);
        console.log(`Active jobs: ${activeJobs}`);
        console.log(`Average calculation (using closedJobsCount): ${closedJobsCount > 0 ? totalDays / closedJobsCount : 0}`);
        console.log("================================\n");
        // Calculate final average based on closed jobs
        responseData.avgTimeToHire =
            closedJobsCount > 0
                ? Math.round(totalDays / closedJobsCount).toString() + " Days"
                : "0 Day";
        // ---------------- SUCCESS RATE ---------------- //
        // Get total applications (all statuses)
        const offerAcceptedCandidates = await db_1.prisma.candidateJob.count({
            where: {
                isActive: true,
                currentStatus: { status: "OFFER_ACCEPTED" },
            },
        });
        // Calculate success rate as (offerAcceptedCandidates / totalCandidates) * 100
        responseData.successRate =
            totalCandidates > 0
                ? ((offerAcceptedCandidates / totalCandidates) * 100).toFixed(2) + "%"
                : "0%";
        (0, response_1.successResponse)(res, responseData, {}, "Analytics fetched successfully", 200);
        return;
    }
    catch (error) {
        console.error("Error fetching analytics:", error);
        (0, response_1.errorResponse)(res, {}, error, "Failed to fetch analytics", 500);
        return;
    }
};
exports.getAnalytics = getAnalytics;
/**
 * Clean up all jobs and candidates data
 * This will delete:
 * - All candidate-related data (CandidateJob, CandidateJobStatus, CandidateResume, TestReports, Candidates)
 * - All job-related data (JobStatus, JobDetail, JobSkill, JobProject, JobDetailQualification, JobDetailBenefitsPerks, Jobs)
 *
 * WARNING: This is a destructive operation and cannot be undone!
 */
const cleanupJobsAndCandidates = async (req, res) => {
    try {
        console.log("🧹 Starting cleanup of all jobs and candidates data...");
        // Step 0: Fetch all S3 file URLs before deleting database records
        console.log("📋 Step 0: Collecting S3 file URLs...");
        // Get all resume URLs
        const candidateResumes = await db_1.prisma.candidateResume.findMany({
            select: { resumeUrl: true },
        });
        // Get all job description URLs
        const jobs = await db_1.prisma.job.findMany({
            select: {
                descriptionUrl: true,
                id: true,
            },
        });
        // Get all offer letter URLs
        const offerLetters = await db_1.prisma.offerLetter.findMany({
            select: { offerLetterUrl: true },
        });
        // Extract S3 keys from URLs
        const extractS3Key = (url) => {
            if (!url)
                return null;
            try {
                // Extract key from URL format: https://bucket.s3.region.amazonaws.com/key
                const urlObj = new URL(url);
                return urlObj.pathname.substring(1); // Remove leading '/'
            }
            catch {
                return null;
            }
        };
        const resumeKeys = candidateResumes
            .map(r => extractS3Key(r.resumeUrl))
            .filter((key) => key !== null);
        const jobDescriptionKeys = jobs
            .map(j => extractS3Key(j.descriptionUrl))
            .filter((key) => key !== null);
        const offerLetterKeys = offerLetters
            .map(ol => extractS3Key(ol.offerLetterUrl))
            .filter((key) => key !== null);
        console.log(`📊 Found ${resumeKeys.length} resumes, ${jobDescriptionKeys.length} job descriptions, ${offerLetterKeys.length} offer letters to delete from S3`);
        // Step 1: Delete all candidate-related data (in proper order due to foreign key constraints)
        console.log("📋 Step 1: Deleting candidate test reports...");
        const deletedTestReports = await db_1.prisma.candidateTestReport.deleteMany({});
        console.log("📋 Step 2: Deleting candidate job status history...");
        const deletedCandidateJobStatuses = await db_1.prisma.candidateJobStatus.deleteMany({});
        console.log("📋 Step 3: Deleting candidate resumes...");
        const deletedCandidateResumes = await db_1.prisma.candidateResume.deleteMany({});
        console.log("📋 Step 4: Deleting offer letters...");
        const deletedOfferLetters = await db_1.prisma.offerLetter.deleteMany({});
        console.log("📋 Step 5: Deleting candidate job applications...");
        const deletedCandidateJobs = await db_1.prisma.candidateJob.deleteMany({});
        console.log("📋 Step 6: Deleting all candidates...");
        const deletedCandidates = await db_1.prisma.candidate.deleteMany({});
        // Step 2: Delete all job-related data (in proper order due to foreign key constraints)
        console.log("📋 Step 7: Deleting job status history...");
        const deletedJobStatuses = await db_1.prisma.jobStatus.deleteMany({});
        console.log("📋 Step 8: Deleting job detail qualifications...");
        const deletedJobDetailQualifications = await db_1.prisma.jobDetailQualification.deleteMany({});
        console.log("📋 Step 9: Deleting job detail benefits & perks...");
        const deletedJobDetailBenefitsPerks = await db_1.prisma.jobDetailBenefitsPerks.deleteMany({});
        console.log("📋 Step 10: Deleting job details...");
        const deletedJobDetails = await db_1.prisma.jobDetail.deleteMany({});
        console.log("📋 Step 11: Deleting job skills...");
        const deletedJobSkills = await db_1.prisma.jobSkill.deleteMany({});
        console.log("📋 Step 12: Deleting job projects...");
        const deletedJobProjects = await db_1.prisma.jobProject.deleteMany({});
        console.log("📋 Step 13: Deleting all jobs...");
        const deletedJobs = await db_1.prisma.job.deleteMany({});
        // Step 3: Delete all files from S3
        console.log("📋 Step 14: Deleting files from S3...");
        let s3DeletionResults = {
            resumes: { deletedCount: 0, errors: [] },
            jobDescriptions: { deletedCount: 0, errors: [] },
            offerLetters: { deletedCount: 0, errors: [] },
        };
        try {
            // Delete resumes from S3
            if (resumeKeys.length > 0) {
                console.log(`🗑️  Deleting ${resumeKeys.length} resume files from S3...`);
                s3DeletionResults.resumes = await (0, S3UploadService_1.deleteMultipleFromS3)(resumeKeys);
                console.log(`✅ Deleted ${s3DeletionResults.resumes.deletedCount} resume files from S3`);
            }
            // Delete job descriptions from S3
            if (jobDescriptionKeys.length > 0) {
                console.log(`🗑️  Deleting ${jobDescriptionKeys.length} job description files from S3...`);
                s3DeletionResults.jobDescriptions = await (0, S3UploadService_1.deleteMultipleFromS3)(jobDescriptionKeys);
                console.log(`✅ Deleted ${s3DeletionResults.jobDescriptions.deletedCount} job description files from S3`);
            }
            // Delete offer letters from S3
            if (offerLetterKeys.length > 0) {
                console.log(`🗑️  Deleting ${offerLetterKeys.length} offer letter files from S3...`);
                s3DeletionResults.offerLetters = await (0, S3UploadService_1.deleteMultipleFromS3)(offerLetterKeys);
                console.log(`✅ Deleted ${s3DeletionResults.offerLetters.deletedCount} offer letter files from S3`);
            }
            // Also delete by common prefixes to catch any orphaned files
            console.log("🗑️  Cleaning up orphaned files by prefix...");
            const prefixResults = await Promise.allSettled([
                (0, S3UploadService_1.deleteByPrefixFromS3)('resumes/'),
                (0, S3UploadService_1.deleteByPrefixFromS3)('job-descriptions/'),
                (0, S3UploadService_1.deleteByPrefixFromS3)('offer-letters/'),
            ]);
            let orphanedFilesDeleted = 0;
            prefixResults.forEach((result, index) => {
                if (result.status === 'fulfilled') {
                    orphanedFilesDeleted += result.value.deletedCount;
                    const prefixName = ['resumes', 'job-descriptions', 'offer-letters'][index];
                    console.log(`✅ Deleted ${result.value.deletedCount} orphaned files from ${prefixName}/`);
                }
            });
            console.log(`📊 Total S3 files deleted: ${s3DeletionResults.resumes.deletedCount + s3DeletionResults.jobDescriptions.deletedCount + s3DeletionResults.offerLetters.deletedCount + orphanedFilesDeleted}`);
        }
        catch (s3Error) {
            console.error("⚠️  Warning: Some S3 files may not have been deleted:", s3Error.message);
            // Continue even if S3 deletion fails
        }
        const result = {
            candidates: {
                testReports: deletedTestReports.count,
                jobStatuses: deletedCandidateJobStatuses.count,
                resumes: deletedCandidateResumes.count,
                offerLetters: deletedOfferLetters.count,
                candidateJobs: deletedCandidateJobs.count,
                candidates: deletedCandidates.count,
            },
            jobs: {
                jobStatuses: deletedJobStatuses.count,
                jobDetailQualifications: deletedJobDetailQualifications.count,
                jobDetailBenefitsPerks: deletedJobDetailBenefitsPerks.count,
                jobDetails: deletedJobDetails.count,
                jobSkills: deletedJobSkills.count,
                jobProjects: deletedJobProjects.count,
                jobs: deletedJobs.count,
            },
            s3Files: {
                resumes: s3DeletionResults.resumes.deletedCount,
                jobDescriptions: s3DeletionResults.jobDescriptions.deletedCount,
                offerLetters: s3DeletionResults.offerLetters.deletedCount,
                totalDeleted: s3DeletionResults.resumes.deletedCount +
                    s3DeletionResults.jobDescriptions.deletedCount +
                    s3DeletionResults.offerLetters.deletedCount,
                errors: [
                    ...s3DeletionResults.resumes.errors,
                    ...s3DeletionResults.jobDescriptions.errors,
                    ...s3DeletionResults.offerLetters.errors,
                ],
            },
        };
        console.log("✅ Cleanup completed successfully!");
        console.log("📊 Deletion Summary:", JSON.stringify(result, null, 2));
        (0, response_1.successResponse)(res, {
            message: "All jobs and candidates data have been successfully deleted",
            deletionSummary: result,
            totalDeleted: {
                candidates: Object.values(result.candidates).reduce((sum, count) => sum + count, 0),
                jobs: Object.values(result.jobs).reduce((sum, count) => sum + count, 0),
                s3Files: result.s3Files.totalDeleted,
            },
        }, {}, "Cleanup completed successfully", 200);
        return;
    }
    catch (error) {
        console.error("❌ Error during cleanup:", error);
        (0, response_1.errorResponse)(res, {}, error, "Failed to cleanup jobs and candidates data", 500);
        return;
    }
};
exports.cleanupJobsAndCandidates = cleanupJobsAndCandidates;
/**
 * Clean up all jobs and candidates data using transaction
 * Alternative method using Prisma transaction for atomic operations
 *
 * WARNING: This is a destructive operation and cannot be undone!
 */
const cleanupJobsAndCandidatesWithTransaction = async (req, res) => {
    try {
        console.log("🧹 Starting cleanup of all jobs and candidates data (with transaction)...");
        // Use Prisma transaction with increased timeout (30 seconds)
        const result = await db_1.prisma.$transaction(async (tx) => {
            // Step 1: Delete all candidate-related data (in proper order due to foreign key constraints)
            console.log("📋 Step 1: Deleting candidate test reports...");
            const deletedTestReports = await tx.candidateTestReport.deleteMany({});
            console.log("📋 Step 2: Deleting candidate job status history...");
            const deletedCandidateJobStatuses = await tx.candidateJobStatus.deleteMany({});
            console.log("📋 Step 3: Deleting candidate resumes...");
            const deletedCandidateResumes = await tx.candidateResume.deleteMany({});
            console.log("📋 Step 4: Deleting candidate job applications...");
            const deletedCandidateJobs = await tx.candidateJob.deleteMany({});
            console.log("📋 Step 5: Deleting all candidates...");
            const deletedCandidates = await tx.candidate.deleteMany({});
            // Step 2: Delete all job-related data (in proper order due to foreign key constraints)
            console.log("📋 Step 6: Deleting job status history...");
            const deletedJobStatuses = await tx.jobStatus.deleteMany({});
            console.log("📋 Step 7: Deleting job detail qualifications...");
            const deletedJobDetailQualifications = await tx.jobDetailQualification.deleteMany({});
            console.log("📋 Step 8: Deleting job detail benefits & perks...");
            const deletedJobDetailBenefitsPerks = await tx.jobDetailBenefitsPerks.deleteMany({});
            console.log("📋 Step 9: Deleting job details...");
            const deletedJobDetails = await tx.jobDetail.deleteMany({});
            console.log("📋 Step 10: Deleting job skills...");
            const deletedJobSkills = await tx.jobSkill.deleteMany({});
            console.log("📋 Step 11: Deleting job projects...");
            const deletedJobProjects = await tx.jobProject.deleteMany({});
            console.log("📋 Step 12: Deleting all jobs...");
            const deletedJobs = await tx.job.deleteMany({});
            return {
                candidates: {
                    testReports: deletedTestReports.count,
                    jobStatuses: deletedCandidateJobStatuses.count,
                    resumes: deletedCandidateResumes.count,
                    candidateJobs: deletedCandidateJobs.count,
                    candidates: deletedCandidates.count,
                },
                jobs: {
                    jobStatuses: deletedJobStatuses.count,
                    jobDetailQualifications: deletedJobDetailQualifications.count,
                    jobDetailBenefitsPerks: deletedJobDetailBenefitsPerks.count,
                    jobDetails: deletedJobDetails.count,
                    jobSkills: deletedJobSkills.count,
                    jobProjects: deletedJobProjects.count,
                    jobs: deletedJobs.count,
                },
            };
        }, {
            maxWait: 30000, // Maximum time to wait for a transaction slot (30s)
            timeout: 30000, // Maximum time the transaction can run (30s)
        });
        console.log("✅ Cleanup completed successfully!");
        console.log("📊 Deletion Summary:", JSON.stringify(result, null, 2));
        (0, response_1.successResponse)(res, {
            message: "All jobs and candidates data have been successfully deleted",
            deletionSummary: result,
            totalDeleted: {
                candidates: Object.values(result.candidates).reduce((sum, count) => sum + count, 0),
                jobs: Object.values(result.jobs).reduce((sum, count) => sum + count, 0),
            },
        }, {}, "Cleanup completed successfully", 200);
        return;
    }
    catch (error) {
        console.error("❌ Error during cleanup:", error);
        (0, response_1.errorResponse)(res, {}, error, "Failed to cleanup jobs and candidates data. Transaction rolled back.", 500);
        return;
    }
};
exports.cleanupJobsAndCandidatesWithTransaction = cleanupJobsAndCandidatesWithTransaction;
