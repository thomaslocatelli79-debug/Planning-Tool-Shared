-- Scheda tecnica semplificata (facoltativo)
ALTER TABLE "ProjectTechnicalData" ADD COLUMN "technicalDefinitionType" TEXT;
ALTER TABLE "ProjectTechnicalData" ADD COLUMN "activitiesRequestedJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "ProjectTechnicalData" ADD COLUMN "activitiesOtherText" TEXT;
