/*
  Warnings:

  - A unique constraint covering the columns `[azureOid]` on the table `users` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "public"."users" ADD COLUMN     "azureOid" TEXT,
ADD COLUMN     "azureTid" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "users_azureOid_key" ON "public"."users"("azureOid");
