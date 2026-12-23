#Requires -Version 5.1
<#
.SYNOPSIS
  Gate di avvio pilot: se il codice e' cambiato, esegue test (inclusi sicurezza),
  build, poi avvia Planning Tool. Se i test falliscono, NON avvia.
#>
[CmdletBinding()]
param(
  [switch]$ForceTest,
  [switch]$SkipBrowser,
  [switch]$NoStart
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$logDir = Join-Path $Root "logs"
if (-not (Test-Path $logDir)) {
  New-Item -ItemType Directory -Path $logDir | Out-Null
}

$npm = Join-Path $env:ProgramFiles "nodejs\npm.cmd"
if (-not (Test-Path $npm)) { $npm = "npm.cmd" }

function Invoke-Npm {
  param([Parameter(Mandatory = $true)][string[]]$NpmArgs)
  Write-Host (">> npm " + ($NpmArgs -join " ")) -ForegroundColor Cyan
  & $npm @NpmArgs
  if ($LASTEXITCODE -ne 0) {
    throw ("Comando fallito: npm " + ($NpmArgs -join " ") + " (exit " + $LASTEXITCODE + ")")
  }
}

Write-Host ""
Write-Host "=== Planning Tool - avvio pilot protetto ===" -ForegroundColor Green
Write-Host ("Cartella: " + $Root)
Write-Host ""

$envFile = Join-Path $Root ".env"
$dbFile = Join-Path $Root "data\planner.db"
if (-not (Test-Path $envFile)) {
  throw "Manca .env. Esegui prima scripts\install-windows.ps1"
}
if (-not (Test-Path $dbFile)) {
  throw "Manca data\planner.db"
}

$hashScript = Join-Path $Root "scripts\pilot-source-hash.mjs"
$currentHash = (& node $hashScript 2>&1 | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($currentHash)) {
  throw "Impossibile calcolare hash sorgenti."
}

$okHashFile = Join-Path $logDir "pilot-last-ok.hash"
$prevHash = ""
if (Test-Path $okHashFile) {
  $prevHash = (Get-Content -Path $okHashFile -Raw -ErrorAction SilentlyContinue)
  if ($null -eq $prevHash) { $prevHash = "" }
  $prevHash = $prevHash.Trim()
}

$buildId = Join-Path $Root ".next\BUILD_ID"
$needTest = $ForceTest -or ($currentHash -ne $prevHash) -or -not (Test-Path $buildId)

if ($needTest) {
  Write-Host "Codice modificato o build assente: eseguo verifica completa..." -ForegroundColor Yellow
  if ($currentHash -ne $prevHash -and $prevHash.Length -gt 0) {
    $prevShort = $prevHash.Substring(0, [Math]::Min(12, $prevHash.Length))
    $curShort = $currentHash.Substring(0, [Math]::Min(12, $currentHash.Length))
    Write-Host ("Hash precedente: " + $prevShort + "...")
    Write-Host ("Hash attuale:    " + $curShort + "...")
  }

  Invoke-Npm -NpmArgs @("run", "typecheck")
  Invoke-Npm -NpmArgs @("run", "test")
  Invoke-Npm -NpmArgs @("run", "verify:security")
  Invoke-Npm -NpmArgs @("run", "build")

  Set-Content -Path $okHashFile -Value $currentHash -Encoding ascii -NoNewline
  Write-Host "Verifica OK. Hash salvato." -ForegroundColor Green
}
else {
  Write-Host "Nessuna modifica al codice dalla ultima verifica OK. Salto i test." -ForegroundColor DarkGreen
}

if ($NoStart) {
  Write-Host "NoStart: uscita dopo verifica."
  exit 0
}

& (Join-Path $PSScriptRoot "stop-production.ps1")
& (Join-Path $PSScriptRoot "start-production.ps1")

if (-not $SkipBrowser) {
  Start-Sleep -Seconds 2
  Start-Process "http://127.0.0.1:3000/login"
}

Write-Host ""
Write-Host "Planning Tool avviato." -ForegroundColor Green
Write-Host "Per fermarlo: STOP-PLANNING-TOOL.cmd"
