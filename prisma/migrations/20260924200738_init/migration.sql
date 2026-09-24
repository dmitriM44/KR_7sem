-- CreateTable
CREATE TABLE "dsl_scripts" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dsl_scripts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "execution_logs" (
    "id" SERIAL NOT NULL,
    "script_id" INTEGER NOT NULL,
    "input_data" JSONB,
    "result" JSONB,
    "execution_time_ms" INTEGER NOT NULL,

    CONSTRAINT "execution_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "execution_logs_script_id_idx" ON "execution_logs"("script_id");

-- AddForeignKey
ALTER TABLE "execution_logs" ADD CONSTRAINT "execution_logs_script_id_fkey" FOREIGN KEY ("script_id") REFERENCES "dsl_scripts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
