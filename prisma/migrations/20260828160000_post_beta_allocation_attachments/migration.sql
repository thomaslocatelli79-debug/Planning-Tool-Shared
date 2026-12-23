-- Post-beta: allocation overlap/multi-resource + attachment metadata (additive)

ALTER TABLE "PlanningAssignment" ADD COLUMN "allocationKind" TEXT NOT NULL DEFAULT 'PRIMARY';
ALTER TABLE "PlanningAssignment" ADD COLUMN "authorizedOverlap" BOOLEAN NOT NULL DEFAULT 0;
ALTER TABLE "PlanningAssignment" ADD COLUMN "overlapGroupId" TEXT;
ALTER TABLE "PlanningAssignment" ADD COLUMN "overlapAuthorizedAt" DATETIME;
ALTER TABLE "PlanningAssignment" ADD COLUMN "overlapAuthorizedById" TEXT;
ALTER TABLE "PlanningAssignment" ADD COLUMN "replacedAssignmentId" TEXT;

CREATE INDEX "PlanningAssignment_allocationKind_idx" ON "PlanningAssignment"("allocationKind");
CREATE INDEX "PlanningAssignment_overlapGroupId_idx" ON "PlanningAssignment"("overlapGroupId");

ALTER TABLE "Issue" ADD COLUMN "planningImpact" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "Issue" ADD COLUMN "followUpType" TEXT;

CREATE INDEX "Issue_planningImpact_idx" ON "Issue"("planningImpact");
CREATE INDEX "Issue_followUpType_idx" ON "Issue"("followUpType");

CREATE TABLE "ProjectAttachment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "externalUrl" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'EXTERNAL_LINK',
    "visibility" TEXT NOT NULL DEFAULT 'INTERNO',
    "mimeHint" TEXT,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "ProjectAttachment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProjectAttachment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "ProjectAttachment_projectId_deletedAt_idx" ON "ProjectAttachment"("projectId", "deletedAt");
CREATE INDEX "ProjectAttachment_visibility_idx" ON "ProjectAttachment"("visibility");
CREATE INDEX "ProjectAttachment_category_idx" ON "ProjectAttachment"("category");
