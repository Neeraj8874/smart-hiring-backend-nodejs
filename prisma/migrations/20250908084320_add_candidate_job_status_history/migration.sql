/*
  Warnings:

  - You are about to drop the column `status` on the `candidate_jobs` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "public"."CandidateJobStatusValue" AS ENUM ('APPLIED', 'SCREENING', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'TECHNICAL_TEST_SENT', 'TECHNICAL_TEST_COMPLETED', 'TECHNICAL_TEST_PASSED', 'TECHNICAL_TEST_FAILED', 'HR_ROUND', 'FINAL_ROUND', 'SELECTED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'JOINED', 'REJECTED', 'WITHDRAWN', 'ON_HOLD');

-- DropIndex
DROP INDEX "public"."candidate_jobs_status_idx";

-- AlterTable
ALTER TABLE "public"."candidate_jobs" DROP COLUMN "status",
ADD COLUMN     "current_status_id" TEXT;

-- CreateTable
CREATE TABLE "public"."candidate_job_status" (
    "id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "status" "public"."CandidateJobStatusValue" NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "updated_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "candidate_job_id" TEXT NOT NULL,

    CONSTRAINT "candidate_job_status_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "candidate_job_status_candidate_job_id_idx" ON "public"."candidate_job_status"("candidate_job_id");

-- CreateIndex
CREATE INDEX "candidate_job_status_status_idx" ON "public"."candidate_job_status"("status");

-- CreateIndex
CREATE INDEX "candidate_jobs_current_status_id_idx" ON "public"."candidate_jobs"("current_status_id");

-- AddForeignKey
ALTER TABLE "public"."candidate_jobs" ADD CONSTRAINT "candidate_jobs_current_status_id_fkey" FOREIGN KEY ("current_status_id") REFERENCES "public"."candidate_job_status"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."candidate_job_status" ADD CONSTRAINT "candidate_job_status_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."candidate_job_status" ADD CONSTRAINT "candidate_job_status_candidate_job_id_fkey" FOREIGN KEY ("candidate_job_id") REFERENCES "public"."candidate_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."candidate_job_status" ADD CONSTRAINT "candidate_job_status_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
