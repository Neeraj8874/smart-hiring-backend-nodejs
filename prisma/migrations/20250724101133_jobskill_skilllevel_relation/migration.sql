/*
  Warnings:

  - You are about to drop the column `level` on the `job_skills` table. All the data in the column will be lost.
  - Added the required column `level_id` to the `job_skills` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "job_skills" DROP COLUMN "level",
ADD COLUMN     "level_id" TEXT NOT NULL;

-- DropEnum
DROP TYPE "SkillLevel";

-- CreateTable
CREATE TABLE "skill_levels" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minExp" DOUBLE PRECISION,
    "maxExp" DOUBLE PRECISION,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skill_levels_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "skill_levels_name_key" ON "skill_levels"("name");

-- AddForeignKey
ALTER TABLE "job_skills" ADD CONSTRAINT "job_skills_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "skill_levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
