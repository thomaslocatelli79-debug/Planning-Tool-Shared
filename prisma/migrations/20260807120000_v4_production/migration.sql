-- Installation Planner v4: H&S, logistics, installer notes, config catalogs
-- Non-destructive additive migration.

CREATE TABLE IF NOT EXISTS "ConfigOption" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "category" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "requiresText" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME
);

CREATE UNIQUE INDEX IF NOT EXISTS "ConfigOption_category_code_key" ON "ConfigOption"("category", "code");
CREATE INDEX IF NOT EXISTS "ConfigOption_category_isActive_sortOrder_idx" ON "ConfigOption"("category", "isActive", "sortOrder");
CREATE INDEX IF NOT EXISTS "ConfigOption_deletedAt_idx" ON "ConfigOption"("deletedAt");

ALTER TABLE "Project" ADD COLUMN "hsSiteAccessStatus" TEXT NOT NULL DEFAULT 'DA_VERIFICARE';
ALTER TABLE "Project" ADD COLUMN "hsDocsStatus" TEXT NOT NULL DEFAULT 'DA_VERIFICARE';
ALTER TABLE "Project" ADD COLUMN "hsConfirmedAt" DATETIME;
ALTER TABLE "Project" ADD COLUMN "hsConfirmedById" TEXT;
ALTER TABLE "Project" ADD COLUMN "hsNote" TEXT;
ALTER TABLE "Project" ADD COLUMN "deliveryStatus" TEXT NOT NULL DEFAULT 'DA_DEFINIRE';
ALTER TABLE "Project" ADD COLUMN "unloadingStatus" TEXT NOT NULL DEFAULT 'DA_DEFINIRE';
ALTER TABLE "Project" ADD COLUMN "installerNote" TEXT;
ALTER TABLE "Project" ADD COLUMN "installerNoteAt" DATETIME;
ALTER TABLE "Project" ADD COLUMN "installerNoteById" TEXT;
ALTER TABLE "Project" ADD COLUMN "electricalOtherText" TEXT;
ALTER TABLE "Project" ADD COLUMN "civilOtherText" TEXT;
ALTER TABLE "Project" ADD COLUMN "liftingOtherText" TEXT;
