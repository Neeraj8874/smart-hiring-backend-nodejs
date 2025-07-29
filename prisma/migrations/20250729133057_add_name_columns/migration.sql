/*
  Warnings:

  - You are about to drop the column `title` on the `job_roles` table. All the data in the column will be lost.
  - You are about to drop the column `type` on the `job_types` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[name]` on the table `job_roles` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[name]` on the table `job_types` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `name` to the `job_roles` table without a default value. This is not possible if the table is not empty.
  - Added the required column `name` to the `job_types` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "public"."job_roles_title_key";

-- DropIndex
DROP INDEX "public"."job_types_type_key";

-- AlterTable
ALTER TABLE "public"."job_roles" DROP COLUMN "title",
ADD COLUMN     "name" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "public"."job_types" DROP COLUMN "type",
ADD COLUMN     "name" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "job_roles_name_key" ON "public"."job_roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "job_types_name_key" ON "public"."job_types"("name");
