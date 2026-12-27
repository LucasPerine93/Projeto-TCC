-- CreateEnum
CREATE TYPE "CaseOutcome" AS ENUM ('TREATED', 'LOGGED', 'FALSE_DETECTION');

-- AlterTable
ALTER TABLE "DetectionEvent" ADD COLUMN     "resolutionId" UUID;

-- AlterTable
ALTER TABLE "EventReview" ADD COLUMN     "resolutionId" UUID;

-- AlterTable
ALTER TABLE "TrackSample" ADD COLUMN     "risk" BOOLEAN;

-- CreateTable
CREATE TABLE "CaseResolution" (
    "id" UUID NOT NULL,
    "outcome" "CaseOutcome" NOT NULL,
    "incidentId" UUID,
    "eventCount" INTEGER NOT NULL,
    "note" VARCHAR(500),
    "resolvedById" UUID NOT NULL,
    "resolvedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undoneById" UUID,
    "undoneAt" TIMESTAMPTZ(3),

    CONSTRAINT "CaseResolution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SettingChange" (
    "id" BIGSERIAL NOT NULL,
    "key" VARCHAR(40) NOT NULL,
    "value" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedById" UUID NOT NULL,

    CONSTRAINT "SettingChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserPreference" (
    "userId" UUID NOT NULL,
    "theme" VARCHAR(10) NOT NULL DEFAULT 'claro',
    "blocks" JSONB NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE INDEX "CaseResolution_incidentId_idx" ON "CaseResolution"("incidentId");

-- CreateIndex
CREATE INDEX "SettingChange_key_createdAt_idx" ON "SettingChange"("key", "createdAt");

-- CreateIndex
CREATE INDEX "DetectionEvent_resolutionId_idx" ON "DetectionEvent"("resolutionId");

-- AddForeignKey
ALTER TABLE "DetectionEvent" ADD CONSTRAINT "DetectionEvent_resolutionId_fkey" FOREIGN KEY ("resolutionId") REFERENCES "CaseResolution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventReview" ADD CONSTRAINT "EventReview_resolutionId_fkey" FOREIGN KEY ("resolutionId") REFERENCES "CaseResolution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseResolution" ADD CONSTRAINT "CaseResolution_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseResolution" ADD CONSTRAINT "CaseResolution_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseResolution" ADD CONSTRAINT "CaseResolution_undoneById_fkey" FOREIGN KEY ("undoneById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SettingChange" ADD CONSTRAINT "SettingChange_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserPreference" ADD CONSTRAINT "UserPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
