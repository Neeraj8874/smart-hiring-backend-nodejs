/*
  Warnings:

  - You are about to drop the column `level_id` on the `job_skills` table. All the data in the column will be lost.
  - You are about to drop the column `maxExp` on the `skill_levels` table. All the data in the column will be lost.
  - You are about to drop the column `minExp` on the `skill_levels` table. All the data in the column will be lost.
  - Added the required column `skill_level_id` to the `job_skills` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "job_skills" DROP CONSTRAINT "job_skills_level_id_fkey";

-- AlterTable
ALTER TABLE "job_skills" DROP COLUMN "level_id",
ADD COLUMN     "skill_level_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "skill_levels" DROP COLUMN "maxExp",
DROP COLUMN "minExp",
ADD COLUMN     "max_exp" DOUBLE PRECISION,
ADD COLUMN     "min_exp" DOUBLE PRECISION;

-- AddForeignKey
ALTER TABLE "job_skills" ADD CONSTRAINT "job_skills_skill_level_id_fkey" FOREIGN KEY ("skill_level_id") REFERENCES "skill_levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
