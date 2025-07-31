// Job Status
export const JobStatus = {
  DRAFT: 'DRAFT',
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
} as const;

export type JobStatus = typeof JobStatus[keyof typeof JobStatus];


// Role
// export const RoleName = {
//   TALENT_ACQUISITION: "TALENT_ACQUISITION",
//   HIRING_MANAGER: "HIRING_MANAGER",
//   ADMIN_IT: "ADMIN_IT",
//   SUPERADMIN: "SUPERADMIN",
//   LEADERSHIP: "LEADERSHIP"
// } as const;

// export type RoleName = typeof RoleName[keyof typeof RoleName];