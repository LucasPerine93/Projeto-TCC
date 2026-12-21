-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "EpiAssessment" AS ENUM ('PRESENT', 'NOT_DETECTED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('PPE_MISSING', 'ZONE_INTRUSION', 'EVENT_RESOLVED', 'INDETERMINATE');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'TECNICO_SST', 'OPERADOR');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'CLOSED');

-- CreateEnum
CREATE TYPE "ActionKind" AS ENUM ('GUIDANCE', 'INSPECTION', 'MAINTENANCE', 'TRAINING', 'OTHER');

-- CreateEnum
CREATE TYPE "ActionStatus" AS ENUM ('PENDING', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReviewReason" AS ENUM ('OCCLUSION', 'WRONG_ASSOCIATION', 'REFLECTION', 'SIMILAR_CLOTHING', 'OTHER');

-- CreateTable
CREATE TABLE "Site" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',

    CONSTRAINT "Site_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Area" (
    "id" UUID NOT NULL,
    "siteId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "widthM" DOUBLE PRECISION NOT NULL,
    "lengthM" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "Area_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Device" (
    "id" TEXT NOT NULL,
    "siteId" UUID NOT NULL,
    "areaId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "lastSeenAt" TIMESTAMPTZ(3),
    "firmwareVersion" TEXT,
    "modelVersion" TEXT,

    CONSTRAINT "Device_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Calibration" (
    "deviceId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "imagePoints" JSONB NOT NULL,
    "imageWidth" INTEGER NOT NULL,
    "imageHeight" INTEGER NOT NULL,
    "widthM" DOUBLE PRECISION NOT NULL,
    "lengthM" DOUBLE PRECISION NOT NULL,
    "cameraPose" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Calibration_pkey" PRIMARY KEY ("deviceId","version")
);

-- CreateTable
CREATE TABLE "Zone" (
    "id" TEXT NOT NULL,
    "siteId" UUID NOT NULL,
    "areaId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "polygonXZ" JSONB NOT NULL,
    "severity" "Severity" NOT NULL,
    "restricted" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Zone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ZoneVersion" (
    "zoneId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "polygonXZ" JSONB NOT NULL,
    "severity" "Severity" NOT NULL,
    "restricted" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" UUID,

    CONSTRAINT "ZoneVersion_pkey" PRIMARY KEY ("zoneId","version")
);

-- CreateTable
CREATE TABLE "ZoneEpiRule" (
    "id" UUID NOT NULL,
    "zoneId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "epiTypeId" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "effectiveFrom" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ZoneEpiRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EpiType" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "className" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "EpiType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DetectionEvent" (
    "eventId" UUID NOT NULL,
    "deviceId" TEXT NOT NULL,
    "eventType" "EventType" NOT NULL,
    "capturedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zoneId" TEXT,
    "zoneVersion" INTEGER,
    "homographyVersion" INTEGER,
    "modelVersion" TEXT,
    "xMeters" DOUBLE PRECISION,
    "zMeters" DOUBLE PRECISION,
    "helmet" "EpiAssessment" NOT NULL DEFAULT 'UNKNOWN',
    "vest" "EpiAssessment" NOT NULL DEFAULT 'UNKNOWN',
    "personConfidence" DOUBLE PRECISION,
    "helmetConfidence" DOUBLE PRECISION,
    "vestConfidence" DOUBLE PRECISION,
    "relatedEventId" UUID,
    "trackRef" TEXT,
    "evidenceSha256" TEXT,
    "incidentId" UUID,

    CONSTRAINT "DetectionEvent_pkey" PRIMARY KEY ("eventId")
);

-- CreateTable
CREATE TABLE "EventReview" (
    "eventId" UUID NOT NULL,
    "reason" "ReviewReason" NOT NULL,
    "note" TEXT,
    "reviewedBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventReview_pkey" PRIMARY KEY ("eventId")
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" UUID NOT NULL,
    "firstEventId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "status" "IncidentStatus" NOT NULL DEFAULT 'OPEN',
    "severity" "Severity" NOT NULL,
    "openedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueAt" TIMESTAMPTZ(3),
    "closedAt" TIMESTAMPTZ(3),
    "assignedToId" UUID,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CorrectiveAction" (
    "id" UUID NOT NULL,
    "incidentId" UUID NOT NULL,
    "kind" "ActionKind" NOT NULL,
    "description" TEXT NOT NULL,
    "ownerId" UUID NOT NULL,
    "dueAt" TIMESTAMPTZ(3),
    "status" "ActionStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(3),

    CONSTRAINT "CorrectiveAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ObservationAggregate" (
    "deviceId" TEXT NOT NULL,
    "zoneId" TEXT NOT NULL,
    "zoneVersion" INTEGER NOT NULL,
    "periodStart" TIMESTAMPTZ(3) NOT NULL,
    "periodSeconds" INTEGER NOT NULL,
    "totalSamples" INTEGER NOT NULL,
    "compliantSamples" INTEGER NOT NULL,
    "unknownSamples" INTEGER NOT NULL,

    CONSTRAINT "ObservationAggregate_pkey" PRIMARY KEY ("deviceId","zoneId","zoneVersion","periodStart")
);

-- CreateTable
CREATE TABLE "TrackSample" (
    "deviceId" TEXT NOT NULL,
    "trackRef" TEXT NOT NULL,
    "capturedAt" TIMESTAMPTZ(3) NOT NULL,
    "xMeters" DOUBLE PRECISION NOT NULL,
    "zMeters" DOUBLE PRECISION NOT NULL,
    "helmet" "EpiAssessment" NOT NULL,
    "vest" "EpiAssessment" NOT NULL,
    "zoneId" TEXT,

    CONSTRAINT "TrackSample_pkey" PRIMARY KEY ("deviceId","trackRef","capturedAt")
);

-- CreateTable
CREATE TABLE "DeviceMetric" (
    "deviceId" TEXT NOT NULL,
    "capturedAt" TIMESTAMPTZ(3) NOT NULL,
    "cpuPct" DOUBLE PRECISION NOT NULL,
    "tempC" DOUBLE PRECISION,
    "ramUsedGiB" DOUBLE PRECISION NOT NULL,
    "diskFreeGiB" DOUBLE PRECISION NOT NULL,
    "fps" DOUBLE PRECISION,
    "outboxPending" INTEGER NOT NULL,

    CONSTRAINT "DeviceMetric_pkey" PRIMARY KEY ("deviceId","capturedAt")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "tokenHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" BIGSERIAL NOT NULL,
    "userId" UUID,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EpiDelivery" (
    "id" UUID NOT NULL,
    "epiTypeId" TEXT NOT NULL,
    "employeeReference" TEXT NOT NULL,
    "caNumber" TEXT NOT NULL,
    "deliveredAt" TIMESTAMPTZ(3) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "signatureReference" TEXT,

    CONSTRAINT "EpiDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Site_name_key" ON "Site"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Area_siteId_name_key" ON "Area"("siteId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Device_tokenHash_key" ON "Device"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "ZoneEpiRule_zoneId_version_epiTypeId_key" ON "ZoneEpiRule"("zoneId", "version", "epiTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "EpiType_code_key" ON "EpiType"("code");

-- CreateIndex
CREATE UNIQUE INDEX "EpiType_className_key" ON "EpiType"("className");

-- CreateIndex
CREATE INDEX "DetectionEvent_deviceId_capturedAt_idx" ON "DetectionEvent"("deviceId", "capturedAt");

-- CreateIndex
CREATE INDEX "DetectionEvent_zoneId_capturedAt_idx" ON "DetectionEvent"("zoneId", "capturedAt");

-- CreateIndex
CREATE INDEX "DetectionEvent_relatedEventId_idx" ON "DetectionEvent"("relatedEventId");

-- CreateIndex
CREATE INDEX "DetectionEvent_incidentId_idx" ON "DetectionEvent"("incidentId");

-- CreateIndex
CREATE UNIQUE INDEX "Incident_firstEventId_key" ON "Incident"("firstEventId");

-- CreateIndex
CREATE INDEX "Incident_status_openedAt_idx" ON "Incident"("status", "openedAt");

-- CreateIndex
CREATE INDEX "CorrectiveAction_incidentId_idx" ON "CorrectiveAction"("incidentId");

-- CreateIndex
CREATE INDEX "ObservationAggregate_zoneId_periodStart_idx" ON "ObservationAggregate"("zoneId", "periodStart");

-- CreateIndex
CREATE INDEX "TrackSample_deviceId_capturedAt_idx" ON "TrackSample"("deviceId", "capturedAt");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- AddForeignKey
ALTER TABLE "Area" ADD CONSTRAINT "Area_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Device" ADD CONSTRAINT "Device_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Device" ADD CONSTRAINT "Device_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Calibration" ADD CONSTRAINT "Calibration_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zone" ADD CONSTRAINT "Zone_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zone" ADD CONSTRAINT "Zone_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZoneVersion" ADD CONSTRAINT "ZoneVersion_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZoneVersion" ADD CONSTRAINT "ZoneVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZoneEpiRule" ADD CONSTRAINT "ZoneEpiRule_zoneId_version_fkey" FOREIGN KEY ("zoneId", "version") REFERENCES "ZoneVersion"("zoneId", "version") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZoneEpiRule" ADD CONSTRAINT "ZoneEpiRule_epiTypeId_fkey" FOREIGN KEY ("epiTypeId") REFERENCES "EpiType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetectionEvent" ADD CONSTRAINT "DetectionEvent_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetectionEvent" ADD CONSTRAINT "DetectionEvent_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetectionEvent" ADD CONSTRAINT "DetectionEvent_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventReview" ADD CONSTRAINT "EventReview_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "DetectionEvent"("eventId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventReview" ADD CONSTRAINT "EventReview_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_firstEventId_fkey" FOREIGN KEY ("firstEventId") REFERENCES "DetectionEvent"("eventId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectiveAction" ADD CONSTRAINT "CorrectiveAction_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectiveAction" ADD CONSTRAINT "CorrectiveAction_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObservationAggregate" ADD CONSTRAINT "ObservationAggregate_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObservationAggregate" ADD CONSTRAINT "ObservationAggregate_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrackSample" ADD CONSTRAINT "TrackSample_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceMetric" ADD CONSTRAINT "DeviceMetric_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EpiDelivery" ADD CONSTRAINT "EpiDelivery_epiTypeId_fkey" FOREIGN KEY ("epiTypeId") REFERENCES "EpiType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

