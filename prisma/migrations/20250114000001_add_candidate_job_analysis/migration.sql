-- CreateTable
CREATE TABLE "public"."candidate_job_analyses" (
    "id" TEXT NOT NULL,
    "candidate_job_id" TEXT NOT NULL,
    "match_score" INTEGER NOT NULL,
    "match_reasons" TEXT[],
    "missing_skills" TEXT[],
    "strengths" TEXT[],
    "onboarding_plan" TEXT,
    "talent_acq_notes" TEXT,
    "full_analysis" JSONB,
    "analyzed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "candidate_job_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "candidate_job_analyses_candidate_job_id_key" ON "public"."candidate_job_analyses"("candidate_job_id");

-- CreateIndex
CREATE INDEX "candidate_job_analyses_candidate_job_id_idx" ON "public"."candidate_job_analyses"("candidate_job_id");

-- CreateIndex
CREATE INDEX "candidate_job_analyses_match_score_idx" ON "public"."candidate_job_analyses"("match_score");

-- AddForeignKey
ALTER TABLE "public"."candidate_job_analyses" ADD CONSTRAINT "candidate_job_analyses_candidate_job_id_fkey" FOREIGN KEY ("candidate_job_id") REFERENCES "public"."candidate_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
