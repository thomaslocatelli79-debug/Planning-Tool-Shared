-- AlterTable
ALTER TABLE "PlanningRevision" ADD COLUMN "previousStartDate" DATETIME;
ALTER TABLE "PlanningRevision" ADD COLUMN "previousEndDate" DATETIME;
ALTER TABLE "PlanningRevision" ADD COLUMN "previousDurationDays" REAL;
ALTER TABLE "PlanningRevision" ADD COLUMN "previousTeamId" TEXT;
ALTER TABLE "PlanningRevision" ADD COLUMN "previousTeamLabel" TEXT;
ALTER TABLE "PlanningRevision" ADD COLUMN "reasonCode" TEXT;
ALTER TABLE "PlanningRevision" ADD COLUMN "note" TEXT;
ALTER TABLE "PlanningRevision" ADD COLUMN "linkedIssueId" TEXT;

-- CreateIndex
CREATE INDEX "PlanningRevision_linkedIssueId_idx" ON "PlanningRevision"("linkedIssueId");
