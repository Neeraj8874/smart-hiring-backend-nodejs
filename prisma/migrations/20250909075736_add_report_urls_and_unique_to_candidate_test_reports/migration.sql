-- Add report URL columns to candidate_test_reports
ALTER TABLE "candidate_test_reports" ADD COLUMN "html_report_url" TEXT;
ALTER TABLE "candidate_test_reports" ADD COLUMN "pdf_report_url" TEXT;

-- Add unique constraint on candidate_job_id
CREATE UNIQUE INDEX "candidate_test_reports_candidate_job_id_key" ON "candidate_test_reports"("candidate_job_id");
