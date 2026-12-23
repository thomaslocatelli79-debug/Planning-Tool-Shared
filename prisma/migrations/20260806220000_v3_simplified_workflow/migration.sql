-- Installation Planner v3: simplified readiness, customer communication, supplier defaults
-- Non-destructive additive migration.

-- Supplier defaults
ALTER TABLE "Supplier" ADD COLUMN "defaultTeamCount" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Supplier" ADD COLUMN "defaultTechniciansPerTeam" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "Supplier" ADD COLUMN "defaultBaseLocation" TEXT;
ALTER TABLE "Supplier" ADD COLUMN "standardCapacityNote" TEXT;

-- Project: simplified readiness layer
ALTER TABLE "Project" ADD COLUMN "simplifiedAccessHsStatus" TEXT NOT NULL DEFAULT 'NON_VERIFICATO';
ALTER TABLE "Project" ADD COLUMN "electricalPreparationsJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Project" ADD COLUMN "civilPreparationsJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Project" ADD COLUMN "otherWorksNote" TEXT;
ALTER TABLE "Project" ADD COLUMN "liftingResponsibility" TEXT NOT NULL DEFAULT 'DA_DEFINIRE';
ALTER TABLE "Project" ADD COLUMN "liftingEquipmentTypesJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Project" ADD COLUMN "unloadingResponsibility" TEXT NOT NULL DEFAULT 'DA_DEFINIRE';
ALTER TABLE "Project" ADD COLUMN "materialStatus" TEXT NOT NULL DEFAULT 'DA_VERIFICARE';
ALTER TABLE "Project" ADD COLUMN "simplifiedReadinessResult" TEXT NOT NULL DEFAULT 'TO_VERIFY';

-- Project: customer communication
ALTER TABLE "Project" ADD COLUMN "customerCommunicationStatus" TEXT NOT NULL DEFAULT 'NON_CONTATTATO';
ALTER TABLE "Project" ADD COLUMN "customerCommunicationDate" DATETIME;
ALTER TABLE "Project" ADD COLUMN "customerCommunicationNote" TEXT;
ALTER TABLE "Project" ADD COLUMN "customerCommunicationNextAt" DATETIME;
ALTER TABLE "Project" ADD COLUMN "customerCommunicationById" TEXT;

-- Backfill communication from legacy flags
UPDATE "Project"
SET "customerCommunicationStatus" = CASE
  WHEN "agreedDate" IS NOT NULL OR ("customerContacted" = 1 AND "customerNotContactedFlag" = 0)
    THEN 'ACCETTATO'
  WHEN "customerContacted" = 1 THEN 'CONTATTATO'
  ELSE 'NON_CONTATTATO'
END
WHERE "deletedAt" IS NULL;
