-- AlterTable
ALTER TABLE "public"."candidate_jobs" ADD COLUMN     "schedule_access_key" TEXT;

-- CreateIndex
CREATE INDEX "idx_candidate_jobs_schedule_access_key" ON "public"."candidate_jobs"("schedule_access_key");
