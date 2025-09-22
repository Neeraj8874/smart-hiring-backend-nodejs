-- Remove working_condition_note column from job_details table
ALTER TABLE "job_details" DROP COLUMN IF EXISTS "working_condition_note";
