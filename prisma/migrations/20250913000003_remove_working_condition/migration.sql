-- Remove working_condition_id column from jobs table
ALTER TABLE "jobs" DROP COLUMN IF EXISTS "working_condition_id";

-- Drop the working_conditions table
DROP TABLE IF EXISTS "working_conditions";
