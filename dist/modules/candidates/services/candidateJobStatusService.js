"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bulkUpdateCandidateJobStatus = exports.getCurrentCandidateJobStatus = exports.getCandidateJobStatusHistory = exports.updateCandidateJobStatus = void 0;
const db_1 = require("../../../config/db");
/**
 * Updates the status of a CandidateJob and maintains history
 * @param request - The status update request
 * @returns The updated CandidateJob with new status
 */
const updateCandidateJobStatus = async (request) => {
    const { candidateJobId, status, updatedById, notes } = request;
    // Validate that the candidateJob exists
    const candidateJob = await db_1.prisma.candidateJob.findUnique({
        where: { id: candidateJobId },
        include: {
            candidate: true,
            job: true,
            currentStatus: true
        }
    });
    if (!candidateJob) {
        throw new Error('CandidateJob not found');
    }
    // Validate that the user exists
    const user = await db_1.prisma.user.findUnique({
        where: { id: updatedById }
    });
    if (!user) {
        throw new Error('User not found');
    }
    // Create new status record
    const newStatus = await db_1.prisma.candidateJobStatus.create({
        data: {
            status,
            candidateJobId,
            createdById: updatedById,
            updatedById: updatedById,
            isActive: true,
        },
    });
    // Update the CandidateJob with the new currentStatusId
    const updatedCandidateJob = await db_1.prisma.candidateJob.update({
        where: { id: candidateJobId },
        data: {
            currentStatusId: newStatus.id,
            updatedAt: new Date(),
        },
        include: {
            candidate: {
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                }
            },
            job: {
                select: {
                    id: true,
                    jobId: true,
                    jobRole: {
                        select: {
                            name: true
                        }
                    }
                }
            },
            currentStatus: {
                include: {
                    createdBy: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                        }
                    },
                    updatedBy: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                        }
                    }
                }
            },
            statuses: {
                include: {
                    createdBy: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                        }
                    },
                    updatedBy: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                        }
                    }
                },
                orderBy: {
                    createdAt: 'desc'
                }
            }
        }
    });
    return updatedCandidateJob;
};
exports.updateCandidateJobStatus = updateCandidateJobStatus;
/**
 * Gets the status history for a CandidateJob
 * @param candidateJobId - The ID of the CandidateJob
 * @returns Array of status history records
 */
const getCandidateJobStatusHistory = async (candidateJobId) => {
    const statusHistory = await db_1.prisma.candidateJobStatus.findMany({
        where: {
            candidateJobId,
            isActive: true,
        },
        include: {
            createdBy: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                }
            },
            updatedBy: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                }
            }
        },
        orderBy: {
            createdAt: 'desc'
        }
    });
    return statusHistory.map(status => ({
        id: status.id,
        status: status.status,
        createdAt: status.createdAt,
        createdBy: status.createdBy,
        updatedBy: status.updatedBy,
    }));
};
exports.getCandidateJobStatusHistory = getCandidateJobStatusHistory;
/**
 * Gets the current status of a CandidateJob
 * @param candidateJobId - The ID of the CandidateJob
 * @returns Current status information
 */
const getCurrentCandidateJobStatus = async (candidateJobId) => {
    const candidateJob = await db_1.prisma.candidateJob.findUnique({
        where: { id: candidateJobId },
        include: {
            currentStatus: {
                include: {
                    createdBy: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                        }
                    },
                    updatedBy: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                        }
                    }
                }
            }
        }
    });
    if (!candidateJob) {
        throw new Error('CandidateJob not found');
    }
    return candidateJob.currentStatus;
};
exports.getCurrentCandidateJobStatus = getCurrentCandidateJobStatus;
/**
 * Bulk update status for multiple CandidateJobs
 * @param requests - Array of status update requests
 * @returns Array of updated CandidateJobs
 */
const bulkUpdateCandidateJobStatus = async (requests) => {
    const results = [];
    for (const request of requests) {
        try {
            const result = await (0, exports.updateCandidateJobStatus)(request);
            results.push({ success: true, data: result });
        }
        catch (error) {
            results.push({
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                candidateJobId: request.candidateJobId
            });
        }
    }
    return results;
};
exports.bulkUpdateCandidateJobStatus = bulkUpdateCandidateJobStatus;
