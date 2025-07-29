/*
  Warnings:

  - A unique constraint covering the columns `[jobId]` on the table `job_details` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "job_details_jobId_key" ON "job_details"("jobId");
