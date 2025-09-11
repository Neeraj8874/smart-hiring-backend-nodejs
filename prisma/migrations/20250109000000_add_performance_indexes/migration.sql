-- Add performance indexes for better query performance

-- Candidate search indexes
CREATE INDEX IF NOT EXISTS idx_candidates_search 
ON candidates USING gin(to_tsvector('english', first_name || ' ' || last_name || ' ' || email));

CREATE INDEX IF NOT EXISTS idx_candidates_email_lower 
ON candidates (LOWER(email));

CREATE INDEX IF NOT EXISTS idx_candidates_name_lower 
ON candidates (LOWER(first_name), LOWER(last_name));

-- Job search indexes
CREATE INDEX IF NOT EXISTS idx_jobs_search 
ON jobs USING gin(to_tsvector('english', description || ' ' || job_summary));

-- CandidateJob performance indexes
CREATE INDEX IF NOT EXISTS idx_candidate_jobs_active_status 
ON candidate_jobs (is_active, current_status_id) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_candidate_jobs_job_active 
ON candidate_jobs (job_id, is_active) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_candidate_jobs_candidate_active 
ON candidate_jobs (candidate_id, is_active) WHERE is_active = true;

-- Job performance indexes
CREATE INDEX IF NOT EXISTS idx_jobs_active_status 
ON jobs (is_active, current_status_id) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_jobs_customer_active 
ON jobs (customer_id, is_active) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_jobs_role_active 
ON jobs (job_role_id, is_active) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_jobs_country_active 
ON jobs (country_id, is_active) WHERE is_active = true;

-- JobSkills indexes
CREATE INDEX IF NOT EXISTS idx_job_skills_active 
ON job_skills (job_id, is_active) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_job_skills_skill_active 
ON job_skills (skill_id, is_active) WHERE is_active = true;

-- Status indexes
CREATE INDEX IF NOT EXISTS idx_job_status_job_created 
ON job_status (job_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_candidate_job_status_candidate_job_created 
ON candidate_job_status (candidate_job_id, created_at DESC);

-- Composite indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_candidate_jobs_job_candidate_active 
ON candidate_jobs (job_id, candidate_id, is_active) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_jobs_role_customer_active 
ON jobs (job_role_id, customer_id, is_active) WHERE is_active = true;

-- Date range indexes
CREATE INDEX IF NOT EXISTS idx_candidate_jobs_created_at 
ON candidate_jobs (created_at DESC) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_jobs_created_at 
ON jobs (created_at DESC) WHERE is_active = true;

-- Test report indexes
CREATE INDEX IF NOT EXISTS idx_test_reports_candidate_job_active 
ON candidate_test_reports (candidate_job_id, is_active) WHERE is_active = true;

-- Resume indexes
CREATE INDEX IF NOT EXISTS idx_resumes_candidate_job_active 
ON candidate_resumes (candidate_job_id, is_active) WHERE is_active = true;
