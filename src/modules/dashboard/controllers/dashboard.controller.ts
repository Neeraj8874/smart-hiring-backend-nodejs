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
        status: candidateJob.currentStatus?.status || "no status",
        appliedJobId: candidateJob.job.id,
        appliedJobRole: candidateJob.job.jobRole?.name || "Unknown Role",
        appliedAt:
          candidateJob.currentStatus?.createdAt || candidateJob.createdAt,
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
    // Fetch all jobs with their hired candidates
    const allJobs = await prisma.job.findMany({
      where: { isActive: true },
      select: {
        id: true,
        createdAt: true,
        totalPositions: true,
        candidateJobs: {
          where: {
            isActive: true,
            currentStatus: { status: "OFFER_ACCEPTED" },
          },
          select: {
            currentStatus: { select: { createdAt: true } },
          },
          orderBy: { currentStatus: { createdAt: "desc" } }, // Order by hire date descending
        },
      },
    });

    let totalDays = 0;
    let jobsWithHires = 0;

    // Iterate through each job
    for (const job of allJobs) {
      const hiredCandidates = job.candidateJobs;

      if (hiredCandidates.length > 0) {
        let timeToHire = 0;

        if (job.totalPositions === 1) {
          // Case 1: Single position job
          // Use the hired candidate's hire date
          const hiredAt = hiredCandidates[0].currentStatus?.createdAt;
          if (hiredAt) {
            timeToHire =
              (hiredAt.getTime() - job.createdAt.getTime()) /
              (1000 * 60 * 60 * 24);
          }
        } else {
          // Case 2: Multi-position job
          // Find the last hired candidate's hire date
          const lastHiredCandidate = hiredCandidates[0]; // Already ordered by hire date desc
          const hiredAt = lastHiredCandidate.currentStatus?.createdAt;
          if (hiredAt) {
            timeToHire =
              (hiredAt.getTime() - job.createdAt.getTime()) /
              (1000 * 60 * 60 * 24);
          }
        }

        // Only include positive time values
        if (timeToHire >= 0) {
          totalDays += timeToHire;
          jobsWithHires += 1;
        }
      }
    }

    // Calculate final average
    responseData.avgTimeToHire =
      jobsWithHires > 0
        ? Math.round(totalDays / activeJobs).toString() + " Days"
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
