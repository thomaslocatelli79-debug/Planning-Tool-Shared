#Requires -Version 5.1
<#
.SYNOPSIS
  Ripristina un backup del database. Richiede doppia conferma.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,
  [switch]$Force
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$dbPath = Join-Path $Root "data\planner.db"
$logDir = Join-Path $Root "logs"

if (-not (Test-Path $BackupFile)) {
  $candidate = Join-Path $Root "backups\$BackupFile"
  if (Test-Path $candidate) { $BackupFile = $candidate }
}
if (-not (Test-Path $BackupFile)) {
  throw "File di backup non trovato: $BackupFile"
}

Write-Warning "Il ripristino sostituisce il database attuale con: $BackupFile"
if (-not $Force) {
  $first = Read-Host "Digita RIPRISTINA per continuare"
  if ($first -ne "RIPRISTINA") { throw "Operazione annullata." }
  $second = Read-Host "Conferma definitiva: digita di nuovo RIPRISTINA"
  if ($second -ne "RIPRISTINA") { throw "Operazione annullata." }
}

Write-Host "Arresto eventuale dell'applicazione..." -ForegroundColor Yellow
& (Join-Path $PSScriptRoot "stop-production.ps1") -ErrorAction SilentlyContinue

# Backup di sicurezza del database corrente prima del ripristino.
if (Test-Path $dbPath) {
  $safety = Join-Path $Root ("backups\pre-restore-{0}.db" -f (Get-Date -Format "yyyyMMdd-HHmmss"))
  Copy-Item $dbPath $safety -Force
  Write-Host "Copia di sicurezza salvata in $safety"
}

Copy-Item $BackupFile $dbPath -Force
foreach ($suffix in @("-wal", "-shm")) {
  $side = "$BackupFile$suffix"
  $dest = "$dbPath$suffix"
  if (Test-Path $side) {
    Copy-Item $side $dest -Force
  } elseif (Test-Path $dest) {
    Remove-Item $dest -Force
  }
}

if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
Add-Content -Path (Join-Path $logDir "backup.log") -Value "$(Get-Date -Format o) RESTORE OK from=$BackupFile"

Write-Host "Ripristino completato. Riavvia con .\scripts\start-production.ps1" -ForegroundColor Green
