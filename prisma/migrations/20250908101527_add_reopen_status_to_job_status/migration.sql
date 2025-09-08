/*
  Warnings:

  - The values [SCREENING,SHORTLISTED,INTERVIEW_SCHEDULED,INTERVIEW_COMPLETED,HR_ROUND,FINAL_ROUND,SELECTED,JOINED,WITHDRAWN] on the enum `CandidateJobStatusValue` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "public"."CandidateJobStatusValue_new" AS ENUM ('APPLIED', 'TEST_SENT', 'TEST_COMPLETED', 'TEST_PASSED', 'TEST_FAILED', 'HIRED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'REJECTED', 'ON_HOLD', 'CLOSED');
ALTER TABLE "public"."candidate_job_status" ALTER COLUMN "status" TYPE "public"."CandidateJobStatusValue_new" USING ("status"::text::"public"."CandidateJobStatusValue_new");
ALTER TYPE "public"."CandidateJobStatusValue" RENAME TO "CandidateJobStatusValue_old";
ALTER TYPE "public"."CandidateJobStatusValue_new" RENAME TO "CandidateJobStatusValue";
DROP TYPE "public"."CandidateJobStatusValue_old";
COMMIT;

-- AlterEnum
ALTER TYPE "public"."JobStatusValue" ADD VALUE 'REOPEN';
