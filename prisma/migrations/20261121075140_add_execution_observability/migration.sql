-- AlterTable
ALTER TABLE "execution_logs" ADD COLUMN     "error_code" TEXT,
ADD COLUMN     "error_message" TEXT,
ADD COLUMN     "grammar_version" INTEGER,
ADD COLUMN     "nodes_after" INTEGER,
ADD COLUMN     "nodes_before" INTEGER,
ADD COLUMN     "script_version" INTEGER,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'ok';
