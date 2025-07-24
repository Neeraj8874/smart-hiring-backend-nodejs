export const JobStatus = {
  DRAFT: 'DRAFT',
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
} as const;

export type JobStatus = typeof JobStatus[keyof typeof JobStatus];