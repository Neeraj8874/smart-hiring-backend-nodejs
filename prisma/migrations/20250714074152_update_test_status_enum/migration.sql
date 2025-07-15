/*
  Warnings:

  - The values [PENDING,COMPLETED,LINK_SENT] on the enum `TestStatus` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "TestStatus_new" AS ENUM ('TEST_LINK_PENDING', 'TEST_LINK_SENT', 'TEST_COMPLETED');
ALTER TABLE "Test" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Test" ALTER COLUMN "status" TYPE "TestStatus_new" USING ("status"::text::"TestStatus_new");
ALTER TYPE "TestStatus" RENAME TO "TestStatus_old";
ALTER TYPE "TestStatus_new" RENAME TO "TestStatus";
DROP TYPE "TestStatus_old";
ALTER TABLE "Test" ALTER COLUMN "status" SET DEFAULT 'TEST_LINK_PENDING';
COMMIT;

-- AlterTable
ALTER TABLE "Test" ALTER COLUMN "status" SET DEFAULT 'TEST_LINK_PENDING';
