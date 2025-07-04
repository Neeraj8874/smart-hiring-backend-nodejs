/*
  Warnings:

  - You are about to drop the column `title` on the `Job` table. All the data in the column will be lost.
  - The `descriptionUrl` column on the `Job` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Added the required column `description` to the `Job` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Job" DROP COLUMN "title",
ADD COLUMN     "description" TEXT NOT NULL,
DROP COLUMN "descriptionUrl",
ADD COLUMN     "descriptionUrl" TEXT[];
