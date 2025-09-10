// Job Reports Types
export interface JobReportQueryParams {
  type: 'by-project' | 'by-role';
  search?: string;
  project?: string;
  role?: string;
  status?: 'OPEN' | 'CLOSED' | 'DRAFT' | 'open' | 'closed' | 'draft';
  page?: number;
  limit?: number; // Default: 10
}

export interface JobByProjectResult {
  projectName: string;
  jobId: string;  // This will now contain the UUID from primary key
  role: string;
  status: string;
}

export interface JobByRoleResult {
  jobRole: string;
  count: number;
  project: string;
}

export interface JobReportResponse {
  type: 'by-project' | 'by-role';
  totalRecords: number;
  page: number;
  pageSize: number;
  totalPages: number;
  results: JobByProjectResult[] | JobByRoleResult[];
}

// Candidate Reports Types
export interface CandidateReportQueryParams {
  type: 'by-role' | 'work-type';
  search?: string;
  jobRole?: string;
  project?: string;
  workType?: 'Hybrid' | 'Offsite' | 'Onsite';
  page?: number;
  limit?: number; // Default: 10
}

export interface CandidateByRoleResult {
  jobRole: string;
  candidateId: string;
  jobId: string;  // This will now contain the UUID from primary key
  project: string;
}

export interface CandidateWorkTypeResult {
  workType: string;
  candidateId: string;
  jobRole: string;
  project: string;
}

export interface CandidateReportResponse {
  type: 'by-role' | 'work-type';
  totalRecords: number;
  page: number;
  pageSize: number;
  totalPages: number;
  results: CandidateByRoleResult[] | CandidateWorkTypeResult[];
}
