-- Additive InstallationQuantity table. Does not update or delete existing rows.

CREATE TABLE "InstallationQuantity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "productCode" TEXT NOT NULL,
    "productLabel" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "occurredAt" DATETIME NOT NULL,
    "source" TEXT NOT NULL,
    "returnVisitId" TEXT,
    "submissionKey" TEXT NOT NULL,
    "supersedesId" TEXT,
    "recordedById" TEXT,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "InstallationQuantity_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InstallationQuantity_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InstallationQuantity_returnVisitId_fkey" FOREIGN KEY ("returnVisitId") REFERENCES "ReturnVisit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InstallationQuantity_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "InstallationQuantity_supersedesId_fkey" FOREIGN KEY ("supersedesId") REFERENCES "InstallationQuantity" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "InstallationQuantity_projectId_deletedAt_idx" ON "InstallationQuantity"("projectId", "deletedAt");
CREATE INDEX "InstallationQuantity_supplierId_occurredAt_idx" ON "InstallationQuantity"("supplierId", "occurredAt");
CREATE INDEX "InstallationQuantity_productCode_occurredAt_idx" ON "InstallationQuantity"("productCode", "occurredAt");
CREATE INDEX "InstallationQuantity_returnVisitId_idx" ON "InstallationQuantity"("returnVisitId");
CREATE INDEX "InstallationQuantity_supersedesId_idx" ON "InstallationQuantity"("supersedesId");
CREATE UNIQUE INDEX "InstallationQuantity_submissionKey_productCode_supplierId_key" ON "InstallationQuantity"("submissionKey", "productCode", "supplierId");

-- One active completion row per project, product and contractor.
CREATE UNIQUE INDEX "InstallationQuantity_active_completion_slot"
ON "InstallationQuantity"("projectId", "productCode", "supplierId")
WHERE "source" = 'COMPLETION' AND "deletedAt" IS NULL;

-- A new completion event cannot join a different active completion batch.
-- Corrections set supersedesId and are not new events.
CREATE TRIGGER "InstallationQuantity_one_completion_batch"
BEFORE INSERT ON "InstallationQuantity"
FOR EACH ROW
WHEN NEW."source" = 'COMPLETION'
  AND NEW."deletedAt" IS NULL
  AND NEW."supersedesId" IS NULL
BEGIN
  SELECT RAISE(ABORT, 'ACTIVE_COMPLETION_BATCH')
  WHERE EXISTS (
    SELECT 1 FROM "InstallationQuantity"
    WHERE "projectId" = NEW."projectId"
      AND "source" = 'COMPLETION'
      AND "deletedAt" IS NULL
      AND "submissionKey" != NEW."submissionKey"
  );
END;
