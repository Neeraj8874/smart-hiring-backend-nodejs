import { Request, Response } from "express";
import { prisma } from "../../../config/db";
import { successResponse, errorResponse } from "../../../utils/response";

export const getAnalytics = async (req: Request, res: Response) => {
  try {
    const responseData: any = {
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
    const [
      totalJobs,
      activeJobs,
      draftJobs,
      closedJobs,
      totalCandidates,
      totalProjects,
      totalJobRoles,
      totalJobTypes,
      totalCountries,
      jobsWithoutCandidates,
    ] = await Promise.all([
      prisma.job.count(),
      prisma.job.count({ where: { currentStatus: { status: "OPEN" } } }),
      prisma.job.count({ where: { currentStatus: { status: "DRAFT" } } }),
      prisma.job.count({ where: { currentStatus: { status: "CLOSED" } } }),
      prisma.candidate.count(),
      prisma.customer.count({ where: { isActive: true } }),
      prisma.jobRole.count({ where: { isActive: true } }),
      prisma.jobType.count({ where: { isActive: true } }),
      prisma.country.count({ where: { isActive: true } }),
      prisma.job.count({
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
    const customersWithJobs = await prisma.customer.findMany({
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
    const jobRoles = await prisma.jobRole.findMany({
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
          candidateCount: r.jobs.reduce(
            (sum, j) => sum + j.candidateJobs.length,
            0
          ),
        })).filter((role) => role.candidateCount > 0)
        .sort((a, b) => b.candidateCount - a.candidateCount),
    };

    // ---------------- TOP SKILLS IN DEMAND ---------------- //
    const skillsWithCount = await prisma.skill.findMany({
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
    const hiredCandidates = await prisma.candidateJob.findMany({
      where: {
        isActive: true,
        currentStatus: {
          status: "OFFER_ACCEPTED" as const,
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
        candidateName:
          candidateJob.candidate.firstName && candidateJob.candidate.lastName
            ? `${candidateJob.candidate.firstName} ${candidateJob.candidate.lastName}`
            : "Unknown Candidate",
        email: candidateJob.candidate.email || "No email",
        phone: candidateJob.candidate.phone || "No phone",
        status: (candidateJob.currentStatus?.status || "no status").replace(/_/g, ' '),
        appliedJobId: candidateJob.job.id,
        appliedJobRole: candidateJob.job.jobRole?.name || "Unknown Role",
        appliedAt:
          candidateJob.currentStatus?.createdAt || candidateJob.createdAt,
      })),
    };

    // ---------------- RECENT JOB POSTINGS (TOP 5) ---------------- //
    const recentJobs = await prisma.job.findMany({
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
    const openings = await prisma.job.groupBy({
      by: ["jobTypeId"],
      _count: { id: true },
      where: { isActive: true },
    });

    // Get job type names
    const jobTypes = await prisma.jobType.findMany({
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
      prisma.candidateJob.findMany({
        where: { isActive: true },
        select: { createdAt: true },
      }),
      prisma.candidateJob.findMany({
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

    const monthlyTrends: Record<
      string,
      { applications: number; hires: number }
    > = {};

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
    const closedJobsWithDetails = await prisma.job.findMany({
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
        } else {
          console.log(` Negative time to close (${timeToClose}), skipping`);
        }
      } else {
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
    const offerAcceptedCandidates = await prisma.candidateJob.count({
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

    successResponse(
      res,
      responseData,
      {},
      "Analytics fetched successfully",
      200
    );
    return;
  } catch (error) {
    console.error("Error fetching analytics:", error);
    errorResponse(res, {}, error, "Failed to fetch analytics", 500);
    return;
  }
};

