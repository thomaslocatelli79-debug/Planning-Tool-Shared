#Requires -Version 5.1
<#
.SYNOPSIS
  Crea un backup consistente del database SQLite (con WAL checkpoint).
#>
[CmdletBinding()]
param(
  [int]$Retention = 0
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$dbPath = Join-Path $Root "data\planner.db"
$backupDir = Join-Path $Root "backups"
$logDir = Join-Path $Root "logs"

if (-not (Test-Path $dbPath)) {
  throw "Database non trovato in $dbPath"
}
if (-not (Test-Path $backupDir)) { New-Item -ItemType Directory -Path $backupDir | Out-Null }
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$target = Join-Path $backupDir "planner-$stamp.db"

Write-Host "Creazione backup: $target" -ForegroundColor Cyan

# Checkpoint WAL per copiare un .db consistente (come il backup in-app).
$sqlite3 = Get-Command sqlite3 -ErrorAction SilentlyContinue
if ($sqlite3) {
  try {
    & sqlite3 $dbPath "PRAGMA wal_checkpoint(TRUNCATE);"
  } catch {
    Write-Warning "WAL checkpoint non riuscito; si procede con copia .db + WAL/SHM."
  }
} else {
  # Fallback senza sqlite3: copia anche WAL/SHM se presenti.
  Write-Host "sqlite3 non trovato: copia a freddo .db (+ WAL/SHM se presenti)." -ForegroundColor Yellow
}

Copy-Item $dbPath $target -Force
foreach ($suffix in @("-wal", "-shm")) {
  $side = "$dbPath$suffix"
  if (Test-Path $side) {
    Copy-Item $side "$target$suffix" -Force
  }
}

$size = (Get-Item $target).Length
$logLine = "$(Get-Date -Format o) BACKUP OK file=$target size=$size"
Add-Content -Path (Join-Path $logDir "backup.log") -Value $logLine

if ($Retention -le 0) {
  $envPath = Join-Path $Root ".env"
  if (Test-Path $envPath) {
    $line = Get-Content $envPath | Where-Object { $_ -match '^BACKUP_RETENTION=' } | Select-Object -First 1
    if ($line) { $Retention = [int]($line -replace '^BACKUP_RETENTION=', '') }
  }
  if ($Retention -le 0) { $Retention = 10 }
}

$old = Get-ChildItem $backupDir -Filter "planner-*.db" |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip $Retention
foreach ($file in $old) {
  # Conserva i backup AUDIT-* fuori dalla retention automatica.
  if ($file.Name -match 'AUDIT') { continue }
  Remove-Item $file.FullName -Force
  Remove-Item "$($file.FullName)-wal" -Force -ErrorAction SilentlyContinue
  Remove-Item "$($file.FullName)-shm" -Force -ErrorAction SilentlyContinue
  Write-Host "Rimosso backup vecchio: $($file.Name)"
}

# Copia secondaria opzionale (env di processo o BACKUP_SECONDARY_PATH nel .env)
$secondary = $env:BACKUP_SECONDARY_PATH
if (-not $secondary) {
  $envPath = Join-Path $Root ".env"
  if (Test-Path $envPath) {
    $line = Get-Content $envPath | Where-Object { $_ -match '^BACKUP_SECONDARY_PATH=' } | Select-Object -First 1
    if ($line) {
      $secondary = ($line -replace '^BACKUP_SECONDARY_PATH=', '').Trim().Trim('"').Trim("'")
    }
  }
}
if ($secondary) { $secondary = $secondary.Trim() }
if (-not $secondary) { $secondary = $null }
if ($secondary) {
  try {
    if (-not (Test-Path $secondary)) { New-Item -ItemType Directory -Path $secondary -Force | Out-Null }
    $dest = Join-Path $secondary (Split-Path $target -Leaf)
    Copy-Item $target $dest -Force
    $hash = (Get-FileHash $target -Algorithm SHA256).Hash
    $hash2 = (Get-FileHash $dest -Algorithm SHA256).Hash
    if ($hash -ne $hash2) { throw "SHA256 secondario non coincide" }
    Add-Content -Path (Join-Path $logDir "backup.log") -Value "$(Get-Date -Format o) SECONDARY_OK file=$dest sha256=$hash"
    Write-Host "Copia secondaria OK: $dest" -ForegroundColor Green
  } catch {
    Write-Warning "Copia secondaria non riuscita: $_ (il backup locale resta valido)"
    Add-Content -Path (Join-Path $logDir "backup.log") -Value "$(Get-Date -Format o) SECONDARY_FAIL error=$($_.Exception.Message)"
  }
}

Write-Host "Backup completato ($([math]::Round($size/1KB,1)) KB)." -ForegroundColor Green
Write-Host $target
