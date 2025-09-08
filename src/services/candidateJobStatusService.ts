import { prisma } from '../config/db';
import { Prisma } from '@prisma/client';

type CandidateJobStatusValue = Prisma.CandidateJobStatusValue;

export interface UpdateCandidateJobStatusRequest {
  candidateJobId: string;
  status: CandidateJobStatusValue;
  updatedById: string;
  notes?: string;
}

export interface CandidateJobStatusHistory {
  id: string;
  status: CandidateJobStatusValue;
  createdAt: Date;
  createdBy: {
    id: string;
    name: string;
    email: string;
  };
  updatedBy: {
    id: string;
    name: string;
    email: string;
  };
}

/**
 * Updates the status of a CandidateJob and maintains history
 * @param request - The status update request
 * @returns The updated CandidateJob with new status
 */
export const updateCandidateJobStatus = async (request: UpdateCandidateJobStatusRequest) => {
  const { candidateJobId, status, updatedById, notes } = request;

  // Validate that the candidateJob exists
  const candidateJob = await prisma.candidateJob.findUnique({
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
  const user = await prisma.user.findUnique({
    where: { id: updatedById }
  });

  if (!user) {
    throw new Error('User not found');
  }

  // Create new status record
  const newStatus = await prisma.candidateJobStatus.create({
    data: {
      status,
      candidateJobId,
      createdById: updatedById,
      updatedById: updatedById,
      isActive: true,
    },
  });

  // Update the CandidateJob with the new currentStatusId
  const updatedCandidateJob = await prisma.candidateJob.update({
    where: { id: candidateJobId },
    data: {
      currentStatusId: newStatus.id,
      updatedAt: new Date(),
    },
    include: {
      candidate: {
        select: {
          id: true,
          name: true,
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

/**
 * Gets the status history for a CandidateJob
 * @param candidateJobId - The ID of the CandidateJob
 * @returns Array of status history records
 */
export const getCandidateJobStatusHistory = async (candidateJobId: string): Promise<CandidateJobStatusHistory[]> => {
  const statusHistory = await prisma.candidateJobStatus.findMany({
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

/**
 * Gets the current status of a CandidateJob
 * @param candidateJobId - The ID of the CandidateJob
 * @returns Current status information
 */
export const getCurrentCandidateJobStatus = async (candidateJobId: string) => {
  const candidateJob = await prisma.candidateJob.findUnique({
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

/**
 * Bulk update status for multiple CandidateJobs
 * @param requests - Array of status update requests
 * @returns Array of updated CandidateJobs
 */
export const bulkUpdateCandidateJobStatus = async (requests: UpdateCandidateJobStatusRequest[]) => {
  const results = [];
  
  for (const request of requests) {
    try {
      const result = await updateCandidateJobStatus(request);
      results.push({ success: true, data: result });
    } catch (error) {
      results.push({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error',
        candidateJobId: request.candidateJobId 
      });
    }
  }
  
  return results;
};
