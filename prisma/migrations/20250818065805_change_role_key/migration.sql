/*
  Warnings:

  - The `name` column on the `roles` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- AlterTable
ALTER TABLE "public"."roles" ADD COLUMN     "key" "public"."RoleName",
DROP COLUMN "name",
ADD COLUMN     "name" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "public"."roles"("name");
