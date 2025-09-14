-- AlterTable
ALTER TABLE "jobs" DROP COLUMN "benefits_perks_id";

-- CreateTable
CREATE TABLE "job_detail_benefits_perks" (
    "id" TEXT NOT NULL,
    "job_detail_id" TEXT NOT NULL,
    "benefits_perks_id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_detail_benefits_perks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "job_detail_benefits_perks_job_detail_id_benefits_perks_id_key" ON "job_detail_benefits_perks"("job_detail_id", "benefits_perks_id");

-- AddForeignKey
ALTER TABLE "job_detail_benefits_perks" ADD CONSTRAINT "job_detail_benefits_perks_job_detail_id_fkey" FOREIGN KEY ("job_detail_id") REFERENCES "job_details"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_detail_benefits_perks" ADD CONSTRAINT "job_detail_benefits_perks_benefits_perks_id_fkey" FOREIGN KEY ("benefits_perks_id") REFERENCES "benefits_perks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
