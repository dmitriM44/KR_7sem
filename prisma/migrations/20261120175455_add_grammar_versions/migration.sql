-- CreateTable
CREATE TABLE "grammar_versions" (
    "id" SERIAL NOT NULL,
    "definition" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grammar_versions_pkey" PRIMARY KEY ("id")
);
