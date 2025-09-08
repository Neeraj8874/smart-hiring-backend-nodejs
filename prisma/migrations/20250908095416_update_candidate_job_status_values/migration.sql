/*
  Warnings:

  - The values [TECHNICAL_TEST_SENT,TECHNICAL_TEST_COMPLETED,TECHNICAL_TEST_PASSED,TECHNICAL_TEST_FAILED] on the enum `CandidateJobStatusValue` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "public"."CandidateJobStatusValue_new" AS ENUM ('APPLIED', 'SCREENING', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'TEST_SENT', 'TEST_COMPLETED', 'TEST_PASSED', 'TEST_FAILED', 'HR_ROUND', 'FINAL_ROUND', 'SELECTED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'JOINED', 'REJECTED', 'WITHDRAWN', 'ON_HOLD');
ALTER TABLE "public"."candidate_job_status" ALTER COLUMN "status" TYPE "public"."CandidateJobStatusValue_new" USING ("status"::text::"public"."CandidateJobStatusValue_new");
ALTER TYPE "public"."CandidateJobStatusValue" RENAME TO "CandidateJobStatusValue_old";
ALTER TYPE "public"."CandidateJobStatusValue_new" RENAME TO "CandidateJobStatusValue";
DROP TYPE "public"."CandidateJobStatusValue_old";
COMMIT;
