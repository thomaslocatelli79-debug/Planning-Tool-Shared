#Requires -Version 5.1
<#
.SYNOPSIS
  Aggiorna l'applicazione: dipendenze, migrazioni e build, senza cancellare i dati.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "Aggiornamento Planning Tool v2..." -ForegroundColor Cyan
Write-Host "1) Arresto servizio" -ForegroundColor Yellow
& (Join-Path $PSScriptRoot "stop-production.ps1") -ErrorAction SilentlyContinue

Write-Host "2) Backup database" -ForegroundColor Yellow
& (Join-Path $PSScriptRoot "backup.ps1")
if ($LASTEXITCODE -ne 0) { throw "Backup obbligatorio non riuscito: aggiornamento interrotto." }

Write-Host "3) Dipendenze" -ForegroundColor Yellow
npm install
if ($LASTEXITCODE -ne 0) { throw "npm install non riuscito. Ripristinare dal backup se necessario." }

Write-Host "4) Migrazioni Prisma (non distruttive)" -ForegroundColor Yellow
npx prisma generate
npx prisma migrate deploy
if ($LASTEXITCODE -ne 0) {
  Write-Host "ROLLBACK: le migrazioni sono fallite. Ripristinare con:" -ForegroundColor Red
  Write-Host '  .\scripts\restore.ps1 -BackupFile "<ultimo-backup>.db"' -ForegroundColor Red
  throw "Migrazioni non riuscite."
}

Write-Host "5) Build produzione" -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) {
  Write-Host "Build fallita. Il database potrebbe essere gia' migrato: non fare restore cieco." -ForegroundColor Red
  Write-Host "Verificare i log e, solo se necessario, ripristinare il backup." -ForegroundColor Red
  throw "Build non riuscita."
}

Write-Host "6) Riavvio" -ForegroundColor Yellow
& (Join-Path $PSScriptRoot "start-production.ps1")
Start-Sleep -Seconds 3

Write-Host "7) Health check" -ForegroundColor Yellow
try {
  $response = Invoke-WebRequest -Uri "http://127.0.0.1:3000/login" -UseBasicParsing -TimeoutSec 15
  if ($response.StatusCode -ge 400) { throw "HTTP $($response.StatusCode)" }
  Write-Host "Health check OK ($($response.StatusCode))" -ForegroundColor Green
} catch {
  Write-Host "Health check fallito: $_" -ForegroundColor Red
  Write-Host "Procedura rollback: .\scripts\stop-production.ps1 poi restore del backup." -ForegroundColor Red
  throw
}

Write-Host "Aggiornamento v2 completato." -ForegroundColor Green
