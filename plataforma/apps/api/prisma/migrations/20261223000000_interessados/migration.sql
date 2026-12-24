-- Fase E: contatos do formulário de interesse do site. Sem coluna de IP, de propósito (DECISOES.md).

-- CreateEnum
CREATE TYPE "InterestStatus" AS ENUM ('NOVO', 'RESPONDIDO');

-- CreateTable
CREATE TABLE "Interessado" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "organization" VARCHAR(160),
    "message" VARCHAR(2000) NOT NULL,
    "consentAt" TIMESTAMPTZ(3) NOT NULL,
    "noticeVersion" VARCHAR(20) NOT NULL,
    "status" "InterestStatus" NOT NULL DEFAULT 'NOVO',
    "answeredAt" TIMESTAMPTZ(3),

    CONSTRAINT "Interessado_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Interessado_createdAt_idx" ON "Interessado"("createdAt");

