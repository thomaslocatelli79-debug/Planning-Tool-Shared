-- AlterTable Project: campi preplanning (additivi, non distruttivi)
ALTER TABLE "Project" ADD COLUMN "isPreplanning" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Project" ADD COLUMN "preplanningReliability" TEXT NOT NULL DEFAULT 'MEDIA';
ALTER TABLE "Project" ADD COLUMN "capacityReservationReason" TEXT;
ALTER TABLE "Project" ADD COLUMN "customerNotContactedFlag" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Project" ADD COLUMN "installerNotConfirmedFlag" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Project" ADD COLUMN "matrixCategory" TEXT;

-- AlterTable Notification
ALTER TABLE "Notification" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'INFORMAZIONE';
ALTER TABLE "Notification" ADD COLUMN "priority" TEXT NOT NULL DEFAULT 'NORMALE';
ALTER TABLE "Notification" ADD COLUMN "dueAt" DATETIME;
ALTER TABLE "Notification" ADD COLUMN "completedAt" DATETIME;

-- AlterTable Comment: default condiviso = comportamento v1
ALTER TABLE "Comment" ADD COLUMN "visibility" TEXT NOT NULL DEFAULT 'CONDIVISO_FORNITORE';

-- CreateTable Preplanning
CREATE TABLE "Preplanning" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "teamId" TEXT,
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME NOT NULL,
    "durationDays" REAL NOT NULL DEFAULT 1,
    "technicians" INTEGER NOT NULL DEFAULT 2,
    "priority" TEXT NOT NULL DEFAULT 'NORMALE',
    "reliability" TEXT NOT NULL DEFAULT 'MEDIA',
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PREPLANNED',
    "capacityReservationReason" TEXT,
    "customerNotContacted" BOOLEAN NOT NULL DEFAULT true,
    "installerNotConfirmed" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "convertedAt" DATETIME,
    CONSTRAINT "Preplanning_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Preplanning_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Preplanning_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Preplanning_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable ReturnVisit
CREATE TABLE "ReturnVisit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "supplierId" TEXT,
    "teamId" TEXT,
    "issueId" TEXT,
    "type" TEXT NOT NULL DEFAULT 'RITORNO',
    "reason" TEXT NOT NULL,
    "description" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'NORMALE',
    "durationDays" REAL NOT NULL DEFAULT 1,
    "technicians" INTEGER NOT NULL DEFAULT 1,
    "skills" TEXT NOT NULL DEFAULT '',
    "requestedDate" DATETIME,
    "plannedStart" DATETIME,
    "plannedEnd" DATETIME,
    "ownerUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DA_PIANIFICARE',
    "internalCost" REAL,
    "outcome" TEXT,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "completedAt" DATETIME,
    CONSTRAINT "ReturnVisit_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReturnVisit_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ReturnVisit_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ReturnVisit_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ReturnVisit_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable Holiday
CREATE TABLE "Holiday" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "name" TEXT NOT NULL,
    "isRecurring" BOOLEAN NOT NULL DEFAULT false,
    "region" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ATTIVA',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable UserPreference
CREATE TABLE "UserPreference" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "UserPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Project_isPreplanning_idx" ON "Project"("isPreplanning");
CREATE INDEX "Project_matrixCategory_idx" ON "Project"("matrixCategory");
CREATE INDEX "Notification_userId_completedAt_idx" ON "Notification"("userId", "completedAt");
CREATE INDEX "Notification_category_idx" ON "Notification"("category");
CREATE INDEX "Notification_priority_idx" ON "Notification"("priority");
CREATE INDEX "Comment_visibility_idx" ON "Comment"("visibility");
CREATE INDEX "Preplanning_projectId_status_idx" ON "Preplanning"("projectId", "status");
CREATE INDEX "Preplanning_supplierId_startDate_endDate_idx" ON "Preplanning"("supplierId", "startDate", "endDate");
CREATE INDEX "Preplanning_teamId_startDate_endDate_idx" ON "Preplanning"("teamId", "startDate", "endDate");
CREATE INDEX "Preplanning_status_idx" ON "Preplanning"("status");
CREATE INDEX "Preplanning_deletedAt_idx" ON "Preplanning"("deletedAt");
CREATE INDEX "ReturnVisit_projectId_status_idx" ON "ReturnVisit"("projectId", "status");
CREATE INDEX "ReturnVisit_supplierId_idx" ON "ReturnVisit"("supplierId");
CREATE INDEX "ReturnVisit_teamId_plannedStart_plannedEnd_idx" ON "ReturnVisit"("teamId", "plannedStart", "plannedEnd");
CREATE INDEX "ReturnVisit_type_idx" ON "ReturnVisit"("type");
CREATE INDEX "ReturnVisit_status_idx" ON "ReturnVisit"("status");
CREATE INDEX "ReturnVisit_deletedAt_idx" ON "ReturnVisit"("deletedAt");
CREATE UNIQUE INDEX "Holiday_date_name_key" ON "Holiday"("date", "name");
CREATE INDEX "Holiday_date_idx" ON "Holiday"("date");
CREATE UNIQUE INDEX "UserPreference_userId_key_key" ON "UserPreference"("userId", "key");
CREATE INDEX "UserPreference_userId_idx" ON "UserPreference"("userId");
CREATE INDEX "Supplier_status_idx" ON "Supplier"("status");
