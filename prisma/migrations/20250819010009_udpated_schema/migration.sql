/*
  Warnings:

  - You are about to drop the column `actorId` on the `audit_logs` table. All the data in the column will be lost.
  - You are about to drop the column `jobId` on the `job_details` table. All the data in the column will be lost.
  - You are about to drop the column `jobId` on the `job_status` table. All the data in the column will be lost.
  - You are about to drop the column `currentStatusId` on the `jobs` table. All the data in the column will be lost.
  - The primary key for the `permissions` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `action` on the `permissions` table. All the data in the column will be lost.
  - You are about to drop the column `resource` on the `permissions` table. All the data in the column will be lost.
  - The `id` column on the `permissions` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - You are about to drop the column `changedById` on the `role_histories` table. All the data in the column will be lost.
  - You are about to drop the column `permissionId` on the `role_permissions` table. All the data in the column will be lost.
  - You are about to drop the column `role_id` on the `users` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[job_id]` on the table `job_details` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[key]` on the table `permissions` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[roleId,permission_id]` on the table `role_permissions` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[key]` on the table `roles` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `actor_id` to the `audit_logs` table without a default value. This is not possible if the table is not empty.
  - Added the required column `job_id` to the `job_details` table without a default value. This is not possible if the table is not empty.
  - Added the required column `job_id` to the `job_status` table without a default value. This is not possible if the table is not empty.
  - Added the required column `key` to the `permissions` table without a default value. This is not possible if the table is not empty.
  - Added the required column `name` to the `permissions` table without a default value. This is not possible if the table is not empty.
  - Added the required column `resource_id` to the `permissions` table without a default value. This is not possible if the table is not empty.
  - Added the required column `changed_by_id` to the `role_histories` table without a default value. This is not possible if the table is not empty.
  - Added the required column `permission_id` to the `role_permissions` table without a default value. This is not possible if the table is not empty.
  - Added the required column `key` to the `roles` table without a default value. This is not possible if the table is not empty.
  - Made the column `name` on table `roles` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "public"."audit_logs" DROP CONSTRAINT "audit_logs_actorId_fkey";

-- DropForeignKey
ALTER TABLE "public"."candidate_jobs" DROP CONSTRAINT "candidate_jobs_candidate_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."candidate_jobs" DROP CONSTRAINT "candidate_jobs_job_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."candidate_resumes" DROP CONSTRAINT "candidate_resumes_candidate_job_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."candidate_test_reports" DROP CONSTRAINT "candidate_test_reports_candidate_job_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."job_detail_qualifications" DROP CONSTRAINT "job_detail_qualifications_qualification_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."job_details" DROP CONSTRAINT "job_details_jobId_fkey";

-- DropForeignKey
ALTER TABLE "public"."job_skills" DROP CONSTRAINT "job_skills_job_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."job_skills" DROP CONSTRAINT "job_skills_skill_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."job_status" DROP CONSTRAINT "job_status_jobId_fkey";

-- DropForeignKey
ALTER TABLE "public"."jobs" DROP CONSTRAINT "jobs_currentStatusId_fkey";

-- DropForeignKey
ALTER TABLE "public"."role_histories" DROP CONSTRAINT "role_histories_changedById_fkey";

-- DropForeignKey
ALTER TABLE "public"."role_histories" DROP CONSTRAINT "role_histories_userId_fkey";

-- DropForeignKey
ALTER TABLE "public"."role_permissions" DROP CONSTRAINT "role_permissions_permissionId_fkey";

-- DropForeignKey
ALTER TABLE "public"."role_permissions" DROP CONSTRAINT "role_permissions_roleId_fkey";

-- DropForeignKey
ALTER TABLE "public"."user_roles" DROP CONSTRAINT "user_roles_roleId_fkey";

-- DropForeignKey
ALTER TABLE "public"."user_roles" DROP CONSTRAINT "user_roles_userId_fkey";

-- DropForeignKey
ALTER TABLE "public"."users" DROP CONSTRAINT "users_role_id_fkey";

-- DropIndex
DROP INDEX "public"."job_details_jobId_key";

-- DropIndex
DROP INDEX "public"."permissions_resource_action_key";

-- DropIndex
DROP INDEX "public"."role_permissions_permissionId_idx";

-- DropIndex
DROP INDEX "public"."role_permissions_roleId_permissionId_key";

-- AlterTable
ALTER TABLE "public"."audit_logs" DROP COLUMN "actorId",
ADD COLUMN     "actor_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "public"."job_details" DROP COLUMN "jobId",
ADD COLUMN     "job_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "public"."job_status" DROP COLUMN "jobId",
ADD COLUMN     "job_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "public"."jobs" DROP COLUMN "currentStatusId",
ADD COLUMN     "current_status_id" TEXT;

-- AlterTable
ALTER TABLE "public"."permissions" DROP CONSTRAINT "permissions_pkey",
DROP COLUMN "action",
DROP COLUMN "resource",
ADD COLUMN     "key" TEXT NOT NULL,
ADD COLUMN     "name" TEXT NOT NULL,
ADD COLUMN     "resource_id" INTEGER NOT NULL,
DROP COLUMN "id",
ADD COLUMN     "id" SERIAL NOT NULL,
ADD CONSTRAINT "permissions_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "public"."role_histories" DROP COLUMN "changedById",
ADD COLUMN     "changed_by_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "public"."role_permissions" DROP COLUMN "permissionId",
ADD COLUMN     "permission_id" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "public"."roles" DROP COLUMN "key",
ADD COLUMN     "key" TEXT NOT NULL,
ALTER COLUMN "name" SET NOT NULL;

-- AlterTable
ALTER TABLE "public"."users" DROP COLUMN "role_id";

-- DropEnum
DROP TYPE "public"."RoleName";

-- CreateTable
CREATE TABLE "public"."resources" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "resources_name_key" ON "public"."resources"("name");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_idx" ON "public"."audit_logs"("actor_id");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "public"."audit_logs"("action");

-- CreateIndex
CREATE INDEX "candidate_jobs_candidate_id_idx" ON "public"."candidate_jobs"("candidate_id");

-- CreateIndex
CREATE INDEX "candidate_jobs_job_id_idx" ON "public"."candidate_jobs"("job_id");

-- CreateIndex
CREATE INDEX "candidate_jobs_status_idx" ON "public"."candidate_jobs"("status");

-- CreateIndex
CREATE INDEX "candidate_resumes_candidate_job_id_idx" ON "public"."candidate_resumes"("candidate_job_id");

-- CreateIndex
CREATE INDEX "candidate_test_reports_candidate_job_id_idx" ON "public"."candidate_test_reports"("candidate_job_id");

-- CreateIndex
CREATE INDEX "candidates_email_idx" ON "public"."candidates"("email");

-- CreateIndex
CREATE UNIQUE INDEX "job_details_job_id_key" ON "public"."job_details"("job_id");

-- CreateIndex
CREATE INDEX "job_skills_job_id_idx" ON "public"."job_skills"("job_id");

-- CreateIndex
CREATE INDEX "job_skills_skill_id_idx" ON "public"."job_skills"("skill_id");

-- CreateIndex
CREATE INDEX "job_status_job_id_idx" ON "public"."job_status"("job_id");

-- CreateIndex
CREATE INDEX "job_status_status_idx" ON "public"."job_status"("status");

-- CreateIndex
CREATE INDEX "jobs_job_role_id_idx" ON "public"."jobs"("job_role_id");

-- CreateIndex
CREATE INDEX "jobs_country_id_idx" ON "public"."jobs"("country_id");

-- CreateIndex
CREATE INDEX "jobs_job_type_id_idx" ON "public"."jobs"("job_type_id");

-- CreateIndex
CREATE INDEX "jobs_project_id_idx" ON "public"."jobs"("project_id");

-- CreateIndex
CREATE INDEX "jobs_current_status_id_idx" ON "public"."jobs"("current_status_id");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_key_key" ON "public"."permissions"("key");

-- CreateIndex
CREATE INDEX "role_histories_userId_idx" ON "public"."role_histories"("userId");

-- CreateIndex
CREATE INDEX "role_histories_changed_by_id_idx" ON "public"."role_histories"("changed_by_id");

-- CreateIndex
CREATE INDEX "role_permissions_permission_id_idx" ON "public"."role_permissions"("permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_roleId_permission_id_key" ON "public"."role_permissions"("roleId", "permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_key_key" ON "public"."roles"("key");

-- AddForeignKey
ALTER TABLE "public"."permissions" ADD CONSTRAINT "permissions_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."user_roles" ADD CONSTRAINT "user_roles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."user_roles" ADD CONSTRAINT "user_roles_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "public"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."role_permissions" ADD CONSTRAINT "role_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "public"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."role_histories" ADD CONSTRAINT "role_histories_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."role_histories" ADD CONSTRAINT "role_histories_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."candidate_jobs" ADD CONSTRAINT "candidate_jobs_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."candidate_jobs" ADD CONSTRAINT "candidate_jobs_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."candidate_resumes" ADD CONSTRAINT "candidate_resumes_candidate_job_id_fkey" FOREIGN KEY ("candidate_job_id") REFERENCES "public"."candidate_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."candidate_test_reports" ADD CONSTRAINT "candidate_test_reports_candidate_job_id_fkey" FOREIGN KEY ("candidate_job_id") REFERENCES "public"."candidate_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."jobs" ADD CONSTRAINT "jobs_current_status_id_fkey" FOREIGN KEY ("current_status_id") REFERENCES "public"."job_status"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."job_status" ADD CONSTRAINT "job_status_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."job_details" ADD CONSTRAINT "job_details_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."job_detail_qualifications" ADD CONSTRAINT "job_detail_qualifications_qualification_id_fkey" FOREIGN KEY ("qualification_id") REFERENCES "public"."qualifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."job_skills" ADD CONSTRAINT "job_skills_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."job_skills" ADD CONSTRAINT "job_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;
