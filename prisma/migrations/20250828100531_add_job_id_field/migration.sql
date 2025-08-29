/*
  Warnings:

  - A unique constraint covering the columns `[job_id]` on the table `jobs` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `job_id` to the `jobs` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "public"."jobs" ADD COLUMN     "job_id" TEXT;

-- Update existing records with auto-generated job IDs
DO $$
DECLARE
    job_record RECORD;
    counter INTEGER := 1;
BEGIN
    FOR job_record IN SELECT id FROM "public"."jobs" ORDER BY "created_at"
    LOOP
        UPDATE "public"."jobs" 
        SET "job_id" = 'SH' || LPAD(CAST(counter AS TEXT), 4, '0')
        WHERE id = job_record.id;
        counter := counter + 1;
    END LOOP;
END $$;

-- Make the column NOT NULL after updating existing records
ALTER TABLE "public"."jobs" ALTER COLUMN "job_id" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "jobs_job_id_key" ON "public"."jobs"("job_id");
