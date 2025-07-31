/*
  Warnings:

  - You are about to drop the column `keyId` on the `job_details` table. All the data in the column will be lost.
  - You are about to drop the column `qualificationId` on the `job_details` table. All the data in the column will be lost.
  - You are about to drop the column `value` on the `job_details` table. All the data in the column will be lost.
  - You are about to drop the `job_detail_keys` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "job_details" DROP CONSTRAINT "job_details_keyId_fkey";

-- DropForeignKey
ALTER TABLE "job_details" DROP CONSTRAINT "job_details_qualificationId_fkey";

-- DropIndex
DROP INDEX "job_details_jobId_keyId_key";

-- AlterTable
ALTER TABLE "countries" ADD COLUMN     "currency_symbol" TEXT;

-- AlterTable
ALTER TABLE "job_details" DROP COLUMN "keyId",
DROP COLUMN "qualificationId",
DROP COLUMN "value",
ADD COLUMN     "max_salary" INTEGER,
ADD COLUMN     "min_salary" INTEGER,
ADD COLUMN     "working_condition_note" TEXT;

-- DropTable
DROP TABLE "job_detail_keys";

-- CreateTable
CREATE TABLE "job_detail_qualifications" (
    "id" TEXT NOT NULL,
    "job_detail_id" TEXT NOT NULL,
    "qualification_id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_detail_qualifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "job_detail_qualifications_job_detail_id_qualification_id_key" ON "job_detail_qualifications"("job_detail_id", "qualification_id");

-- AddForeignKey
ALTER TABLE "job_detail_qualifications" ADD CONSTRAINT "job_detail_qualifications_job_detail_id_fkey" FOREIGN KEY ("job_detail_id") REFERENCES "job_details"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_detail_qualifications" ADD CONSTRAINT "job_detail_qualifications_qualification_id_fkey" FOREIGN KEY ("qualification_id") REFERENCES "qualifications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
