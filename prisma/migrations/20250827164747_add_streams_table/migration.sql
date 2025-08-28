-- CreateTable
CREATE TABLE "public"."streams" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "project_id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "streams_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "streams_project_id_idx" ON "public"."streams"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "streams_project_id_name_key" ON "public"."streams"("project_id", "name");

-- AddForeignKey
ALTER TABLE "public"."streams" ADD CONSTRAINT "streams_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
