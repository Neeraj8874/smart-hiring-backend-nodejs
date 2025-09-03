-- CreateTable
CREATE TABLE "public"."job_role_assessment_mappings" (
    "id" TEXT NOT NULL,
    "job_role_id" TEXT NOT NULL,
    "mettl_assessment_id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_role_assessment_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "job_role_assessment_mappings_job_role_id_key" ON "public"."job_role_assessment_mappings"("job_role_id");

-- CreateIndex
CREATE INDEX "idx_job_role_assessment_mettl_id" ON "public"."job_role_assessment_mappings"("mettl_assessment_id");

-- AddForeignKey
ALTER TABLE "public"."job_role_assessment_mappings" ADD CONSTRAINT "job_role_assessment_mappings_job_role_id_fkey" FOREIGN KEY ("job_role_id") REFERENCES "public"."job_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
