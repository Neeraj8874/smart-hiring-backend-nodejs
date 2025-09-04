/*
  Warnings:

  - You are about to drop the column `offer_letter_url` on the `candidates` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "public"."candidates" DROP COLUMN "offer_letter_url";

-- CreateTable
CREATE TABLE "public"."offer_letters" (
    "id" TEXT NOT NULL,
    "candidate_job_id" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offer_letters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "offer_letters_candidate_job_id_idx" ON "public"."offer_letters"("candidate_job_id");

-- AddForeignKey
ALTER TABLE "public"."offer_letters" ADD CONSTRAINT "offer_letters_candidate_job_id_fkey" FOREIGN KEY ("candidate_job_id") REFERENCES "public"."candidate_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
