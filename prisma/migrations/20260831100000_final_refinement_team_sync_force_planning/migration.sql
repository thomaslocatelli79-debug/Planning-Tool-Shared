-- Additive: operational conflict flags on PlanningAssignment.
-- Does not drop columns or destroy historical data.

ALTER TABLE "PlanningAssignment" ADD COLUMN "operationalConflict" BOOLEAN NOT NULL DEFAULT 0;
ALTER TABLE "PlanningAssignment" ADD COLUMN "operationalConflictReason" TEXT;
ALTER TABLE "PlanningAssignment" ADD COLUMN "operationalConflictAt" DATETIME;

CREATE INDEX "PlanningAssignment_operationalConflict_idx" ON "PlanningAssignment"("operationalConflict");
