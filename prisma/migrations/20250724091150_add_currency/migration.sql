/*
  Warnings:

  - A unique constraint covering the columns `[name]` on the table `working_conditions` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "countries" ADD COLUMN     "currency" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "working_conditions_name_key" ON "working_conditions"("name");
