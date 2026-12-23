-- Additive: conferma operativa mezzi in cantiere (solo se responsabilità Azienda).
-- Non droppa colonne e non altera dati storici.

ALTER TABLE "Project" ADD COLUMN "liftingEquipmentOnSiteStatus" TEXT NOT NULL DEFAULT 'DA_VERIFICARE';
