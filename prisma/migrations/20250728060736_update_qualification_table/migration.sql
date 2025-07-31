/*
  Warnings:

  - Added the required column `qualificationId` to the `job_details` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "job_details" ADD COLUMN     "qualificationId" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "qualifications" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "qualifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "qualifications_name_key" ON "qualifications"("name");

-- AddForeignKey
ALTER TABLE "job_details" ADD CONSTRAINT "job_details_qualificationId_fkey" FOREIGN KEY ("qualificationId") REFERENCES "qualifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
