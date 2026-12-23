-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "siteAddress" TEXT NOT NULL,
    "zipCode" TEXT,
    "city" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "macroArea" TEXT NOT NULL,
    "latitude" REAL,
    "longitude" REAL,
    "mapsUrl" TEXT,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "contactEmail" TEXT,
    "plannerId" TEXT,
    "supplierId" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'NORMALE',
    "customerTargetDate" DATETIME,
    "earliestDate" DATETIME,
    "latestDate" DATETIME,
    "hasContractConstraint" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "externalLink" TEXT,
    "status" TEXT NOT NULL DEFAULT 'BOZZA',
    "planningStatus" TEXT NOT NULL DEFAULT 'NON_PIANIFICATA',
    "readinessStatus" TEXT NOT NULL DEFAULT 'NON_AVVIATA',
    "readinessPercent" INTEGER NOT NULL DEFAULT 0,
    "blockingCount" INTEGER NOT NULL DEFAULT 0,
    "customerContacted" BOOLEAN NOT NULL DEFAULT false,
    "customerContactedAt" DATETIME,
    "customerContactedById" TEXT,
    "agreedDate" DATETIME,
    "assignedTeamId" TEXT,
    "plannedStart" DATETIME,
    "plannedEnd" DATETIME,
    "technicians" INTEGER,
    "durationDays" REAL,
    "greenLight" BOOLEAN NOT NULL DEFAULT false,
    "greenLightAt" DATETIME,
    "greenLightById" TEXT,
    "greenLightForced" BOOLEAN NOT NULL DEFAULT false,
    "greenLightReason" TEXT,
    "actualStart" DATETIME,
    "actualEnd" DATETIME,
    "actualDays" REAL,
    "actualTechnicians" INTEGER,
    "finalOutcome" TEXT,
    "finalNote" TEXT,
    "firstProposalAt" DATETIME,
    "confirmedAt" DATETIME,
    "revisionCount" INTEGER NOT NULL DEFAULT 0,
    "postponementCount" INTEGER NOT NULL DEFAULT 0,
    "lastPostponeReason" TEXT,
    "isPreplanning" BOOLEAN NOT NULL DEFAULT false,
    "preplanningReliability" TEXT NOT NULL DEFAULT 'MEDIA',
    "capacityReservationReason" TEXT,
    "customerNotContactedFlag" BOOLEAN NOT NULL DEFAULT true,
    "installerNotConfirmedFlag" BOOLEAN NOT NULL DEFAULT true,
    "matrixCategory" TEXT,
    "simplifiedAccessHsStatus" TEXT NOT NULL DEFAULT 'NON_VERIFICATO',
    "electricalPreparationsJson" JSONB NOT NULL DEFAULT [],
    "civilPreparationsJson" JSONB NOT NULL DEFAULT [],
    "otherWorksNote" TEXT,
    "liftingResponsibility" TEXT NOT NULL DEFAULT 'DA_DEFINIRE',
    "liftingEquipmentTypesJson" JSONB NOT NULL DEFAULT [],
    "unloadingResponsibility" TEXT NOT NULL DEFAULT 'DA_DEFINIRE',
    "materialStatus" TEXT NOT NULL DEFAULT 'DA_VERIFICARE',
    "simplifiedReadinessResult" TEXT NOT NULL DEFAULT 'TO_VERIFY',
    "customerCommunicationStatus" TEXT NOT NULL DEFAULT 'NON_CONTATTATO',
    "customerCommunicationDate" DATETIME,
    "customerCommunicationNote" TEXT,
    "customerCommunicationNextAt" DATETIME,
    "customerCommunicationById" TEXT,
    "hsSiteAccessStatus" TEXT NOT NULL DEFAULT 'DA_VERIFICARE',
    "hsDocsStatus" TEXT NOT NULL DEFAULT 'DA_VERIFICARE',
    "hsConfirmedAt" DATETIME,
    "hsConfirmedById" TEXT,
    "hsNote" TEXT,
    "deliveryStatus" TEXT NOT NULL DEFAULT 'DA_DEFINIRE',
    "unloadingStatus" TEXT NOT NULL DEFAULT 'DA_DEFINIRE',
    "installerNote" TEXT,
    "installerNoteAt" DATETIME,
    "installerNoteById" TEXT,
    "electricalOtherText" TEXT,
    "civilOtherText" TEXT,
    "liftingOtherText" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "archivedAt" DATETIME,
    "deletedAt" DATETIME,
    CONSTRAINT "Project_plannerId_fkey" FOREIGN KEY ("plannerId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Project_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Project_greenLightById_fkey" FOREIGN KEY ("greenLightById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Project_customerContactedById_fkey" FOREIGN KEY ("customerContactedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Project_customerCommunicationById_fkey" FOREIGN KEY ("customerCommunicationById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Project_hsConfirmedById_fkey" FOREIGN KEY ("hsConfirmedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Project_installerNoteById_fkey" FOREIGN KEY ("installerNoteById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Project_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Project_assignedTeamId_fkey" FOREIGN KEY ("assignedTeamId") REFERENCES "Team" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Project" ("actualDays", "actualEnd", "actualStart", "actualTechnicians", "agreedDate", "archivedAt", "assignedTeamId", "blockingCount", "capacityReservationReason", "city", "civilOtherText", "civilPreparationsJson", "code", "confirmedAt", "contactEmail", "contactName", "contactPhone", "createdAt", "createdById", "customerCommunicationById", "customerCommunicationDate", "customerCommunicationNextAt", "customerCommunicationNote", "customerCommunicationStatus", "customerContacted", "customerContactedAt", "customerContactedById", "customerName", "customerNotContactedFlag", "customerTargetDate", "deletedAt", "deliveryStatus", "description", "durationDays", "earliestDate", "electricalOtherText", "electricalPreparationsJson", "externalLink", "finalNote", "finalOutcome", "firstProposalAt", "greenLight", "greenLightAt", "greenLightById", "greenLightForced", "greenLightReason", "hasContractConstraint", "hsConfirmedAt", "hsConfirmedById", "hsDocsStatus", "hsNote", "hsSiteAccessStatus", "id", "installerNotConfirmedFlag", "installerNote", "installerNoteAt", "installerNoteById", "isPreplanning", "lastPostponeReason", "latestDate", "latitude", "liftingEquipmentTypesJson", "liftingOtherText", "liftingResponsibility", "longitude", "macroArea", "mapsUrl", "materialStatus", "matrixCategory", "otherWorksNote", "plannedEnd", "plannedStart", "plannerId", "planningStatus", "postponementCount", "preplanningReliability", "priority", "province", "readinessPercent", "readinessStatus", "region", "revisionCount", "simplifiedAccessHsStatus", "simplifiedReadinessResult", "siteAddress", "status", "supplierId", "technicians", "title", "unloadingResponsibility", "unloadingStatus", "updatedAt", "version", "zipCode") SELECT "actualDays", "actualEnd", "actualStart", "actualTechnicians", "agreedDate", "archivedAt", "assignedTeamId", "blockingCount", "capacityReservationReason", "city", "civilOtherText", "civilPreparationsJson", "code", "confirmedAt", "contactEmail", "contactName", "contactPhone", "createdAt", "createdById", "customerCommunicationById", "customerCommunicationDate", "customerCommunicationNextAt", "customerCommunicationNote", "customerCommunicationStatus", "customerContacted", "customerContactedAt", "customerContactedById", "customerName", "customerNotContactedFlag", "customerTargetDate", "deletedAt", "deliveryStatus", "description", "durationDays", "earliestDate", "electricalOtherText", "electricalPreparationsJson", "externalLink", "finalNote", "finalOutcome", "firstProposalAt", "greenLight", "greenLightAt", "greenLightById", "greenLightForced", "greenLightReason", "hasContractConstraint", "hsConfirmedAt", "hsConfirmedById", "hsDocsStatus", "hsNote", "hsSiteAccessStatus", "id", "installerNotConfirmedFlag", "installerNote", "installerNoteAt", "installerNoteById", "isPreplanning", "lastPostponeReason", "latestDate", "latitude", "liftingEquipmentTypesJson", "liftingOtherText", "liftingResponsibility", "longitude", "macroArea", "mapsUrl", "materialStatus", "matrixCategory", "otherWorksNote", "plannedEnd", "plannedStart", "plannerId", "planningStatus", "postponementCount", "preplanningReliability", "priority", "province", "readinessPercent", "readinessStatus", "region", "revisionCount", "simplifiedAccessHsStatus", "simplifiedReadinessResult", "siteAddress", "status", "supplierId", "technicians", "title", "unloadingResponsibility", "unloadingStatus", "updatedAt", "version", "zipCode" FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
CREATE UNIQUE INDEX "Project_code_key" ON "Project"("code");
CREATE INDEX "Project_status_idx" ON "Project"("status");
CREATE INDEX "Project_planningStatus_idx" ON "Project"("planningStatus");
CREATE INDEX "Project_readinessStatus_idx" ON "Project"("readinessStatus");
CREATE INDEX "Project_macroArea_idx" ON "Project"("macroArea");
CREATE INDEX "Project_region_idx" ON "Project"("region");
CREATE INDEX "Project_priority_idx" ON "Project"("priority");
CREATE INDEX "Project_plannerId_idx" ON "Project"("plannerId");
CREATE INDEX "Project_supplierId_idx" ON "Project"("supplierId");
CREATE INDEX "Project_assignedTeamId_idx" ON "Project"("assignedTeamId");
CREATE INDEX "Project_plannedStart_plannedEnd_idx" ON "Project"("plannedStart", "plannedEnd");
CREATE INDEX "Project_deletedAt_idx" ON "Project"("deletedAt");
CREATE INDEX "Project_customerName_idx" ON "Project"("customerName");
CREATE INDEX "Project_city_idx" ON "Project"("city");
CREATE INDEX "Project_isPreplanning_idx" ON "Project"("isPreplanning");
CREATE INDEX "Project_matrixCategory_idx" ON "Project"("matrixCategory");
CREATE TABLE "new_ProjectTechnicalData" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "totalProducts" INTEGER,
    "mainProductType" TEXT,
    "quantitiesNote" TEXT,
    "dimensionsNote" TEXT,
    "handlingComplexity" TEXT,
    "installationType" TEXT,
    "technicalDefinitionType" TEXT,
    "activitiesRequestedJson" JSONB NOT NULL DEFAULT [],
    "activitiesOtherText" TEXT,
    "dismantlingRequired" BOOLEAN NOT NULL DEFAULT false,
    "electricalConnections" BOOLEAN NOT NULL DEFAULT false,
    "wiringInterlocks" BOOLEAN NOT NULL DEFAULT false,
    "testingRequired" BOOLEAN NOT NULL DEFAULT false,
    "workAtHeight" BOOLEAN NOT NULL DEFAULT false,
    "heightMeters" REAL,
    "workArea" TEXT,
    "siteType" TEXT,
    "specialEnvironment" BOOLEAN NOT NULL DEFAULT false,
    "specialEnvironmentNote" TEXT,
    "allowedHours" TEXT,
    "nightWork" BOOLEAN NOT NULL DEFAULT false,
    "weekendWork" BOOLEAN NOT NULL DEFAULT false,
    "suggestedTechnicians" INTEGER,
    "suggestedDurationDays" REAL,
    "agreedDurationDays" REAL,
    "specialSkills" TEXT,
    "technicalNotes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'COMPILATA',
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "ProjectTechnicalData_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ProjectTechnicalData" ("activitiesOtherText", "activitiesRequestedJson", "agreedDurationDays", "allowedHours", "createdAt", "createdById", "deletedAt", "dimensionsNote", "dismantlingRequired", "electricalConnections", "handlingComplexity", "heightMeters", "id", "installationType", "mainProductType", "nightWork", "projectId", "quantitiesNote", "siteType", "specialEnvironment", "specialEnvironmentNote", "specialSkills", "status", "suggestedDurationDays", "suggestedTechnicians", "technicalDefinitionType", "technicalNotes", "testingRequired", "totalProducts", "updatedAt", "weekendWork", "wiringInterlocks", "workArea", "workAtHeight") SELECT "activitiesOtherText", "activitiesRequestedJson", "agreedDurationDays", "allowedHours", "createdAt", "createdById", "deletedAt", "dimensionsNote", "dismantlingRequired", "electricalConnections", "handlingComplexity", "heightMeters", "id", "installationType", "mainProductType", "nightWork", "projectId", "quantitiesNote", "siteType", "specialEnvironment", "specialEnvironmentNote", "specialSkills", "status", "suggestedDurationDays", "suggestedTechnicians", "technicalDefinitionType", "technicalNotes", "testingRequired", "totalProducts", "updatedAt", "weekendWork", "wiringInterlocks", "workArea", "workAtHeight" FROM "ProjectTechnicalData";
DROP TABLE "ProjectTechnicalData";
ALTER TABLE "new_ProjectTechnicalData" RENAME TO "ProjectTechnicalData";
CREATE UNIQUE INDEX "ProjectTechnicalData_projectId_key" ON "ProjectTechnicalData"("projectId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
