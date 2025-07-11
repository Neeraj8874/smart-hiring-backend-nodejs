-- AlterEnum
ALTER TYPE "TestStatus" ADD VALUE 'LINK_SENT';

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "isTestRequired" BOOLEAN NOT NULL DEFAULT true;
