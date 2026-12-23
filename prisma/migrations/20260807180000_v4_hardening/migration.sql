-- Hardening: metadati backup secondario + hash
ALTER TABLE "BackupRecord" ADD COLUMN "sha256" TEXT;
ALTER TABLE "BackupRecord" ADD COLUMN "secondaryPath" TEXT;
ALTER TABLE "BackupRecord" ADD COLUMN "secondaryStatus" TEXT;
ALTER TABLE "BackupRecord" ADD COLUMN "secondaryError" TEXT;
ALTER TABLE "BackupRecord" ADD COLUMN "secondaryCopiedAt" DATETIME;
