-- CreateTable
CREATE TABLE "job_projects" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_projects_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_job_projects_job_id" ON "job_projects"("job_id");

-- CreateIndex
CREATE INDEX "idx_job_projects_project_id" ON "job_projects"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_project_unique" ON "job_projects"("job_id", "project_id");

-- AddForeignKey
ALTER TABLE "job_projects" ADD CONSTRAINT "job_projects_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_projects" ADD CONSTRAINT "job_projects_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
