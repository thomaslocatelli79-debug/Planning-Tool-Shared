#Requires -Version 5.1
<#
.SYNOPSIS
  Arresta Planning Tool avviato con start-production.ps1.
  Non termina processi non correlati al progetto.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $Root "logs\app.pid"
$launcherLog = Join-Path $Root "logs\launcher.log"

function Write-LaunchInfo([string]$Message) {
  if (-not (Test-Path (Split-Path $launcherLog))) {
    New-Item -ItemType Directory -Path (Split-Path $launcherLog) -Force | Out-Null
  }
  Add-Content -Path $launcherLog -Value ("[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message) -Encoding UTF8
}

function Stop-Tree([int]$ProcessId) {
  try {
    $children = Get-CimInstance Win32_Process -Filter "ParentProcessId=$ProcessId" -ErrorAction SilentlyContinue
    foreach ($child in @($children)) {
      Stop-Tree ([int]$child.ProcessId)
    }
  } catch { }
  try {
    Stop-Process -Id $ProcessId -Force -ErrorAction Stop
    Write-Host "Arrestato processo $ProcessId"
  } catch {
    Write-Host "Processo $ProcessId gia' terminato."
  }
}

function Test-Owned([int]$ProcessId) {
  try {
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$ProcessId" -ErrorAction SilentlyContinue
    if (-not $p) { return $false }
    $cmd = [string]$p.CommandLine
    $rootNorm = $Root.TrimEnd('\')
    if ($cmd -and ($cmd -like "*$rootNorm*")) { return $true }
    if ($cmd -match 'next\s+start' -or $cmd -match 'next-server') { return $true }
  } catch { }
  return $false
}

Write-LaunchInfo "stop-production.ps1 begin"

if (Test-Path $pidFile) {
  $procId = 0
  try { $procId = [int](Get-Content $pidFile -Raw).Trim() } catch { $procId = 0 }
  if ($procId -gt 0) {
    Stop-Tree $procId
    Write-LaunchInfo "Stopped PID tree $procId"
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
} else {
  Write-Host "Nessun file PID trovato. Cerco solo processi Planner sulla porta..."
  $envPath = Join-Path $Root ".env"
  $Port = 3000
  if (Test-Path $envPath) {
    $portLine = Get-Content $envPath | Where-Object { $_ -match '^PORT=' } | Select-Object -First 1
    if ($portLine) { $Port = [int]($portLine -replace '^PORT=', '') }
  }
  $listeners = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($listener in $listeners) {
    $op = [int]$listener.OwningProcess
    if (Test-Owned -ProcessId $op) {
      Stop-Tree $op
      Write-LaunchInfo "Stopped owned listener PID $op"
    } else {
      Write-Host "Porta $Port occupata da un altro processo (PID $op) - non interrotto."
      Write-LaunchInfo "Skipped foreign listener PID $op"
    }
  }
}

Write-Host "Arresto completato." -ForegroundColor Green
Write-LaunchInfo "stop-production.ps1 done"
exit 0
