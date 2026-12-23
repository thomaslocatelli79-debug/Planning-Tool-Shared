#Requires -Version 5.1
<#
.SYNOPSIS
  Arresta solo Planning Tool (processo ufficiale), non processi Node estranei.
#>
[CmdletBinding()]
param(
  [string]$Root = '',
  [switch]$NoPause
)

$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'launcher-common.ps1')

try {
  $Root = Get-PlannerRoot -Hint $Root
} catch {
  Write-Host 'Cartella progetto non valida.'
  if (-not $NoPause) { cmd /c pause | Out-Null }
  exit 1
}

Set-Location -LiteralPath $Root
$logDir = Ensure-LogDir -Root $Root
$Port = Get-PlannerPort -Root $Root
$pidFile = Join-Path $logDir 'app.pid'

Write-Host '========================================'
Write-Host ' Arresto Planning Tool'
Write-Host '========================================'
Write-Host ''
Write-LauncherLog -Root $Root -Message 'LOCAL STOP begin'

$stopped = $false

if (Test-Path -LiteralPath $pidFile) {
  $procId = 0
  try { $procId = [int]((Get-Content -LiteralPath $pidFile -Raw).Trim()) } catch { $procId = 0 }
  if ($procId -gt 0) {
    if (Get-Process -Id $procId -ErrorAction SilentlyContinue) {
      Write-Host ("Arresto processo ufficiale PID {0}..." -f $procId)
      Stop-ProcessTree -ProcessId $procId
      $stopped = $true
      Write-LauncherLog -Root $Root -Message ("Stopped app.pid tree pid={0}" -f $procId)
    } else {
      Write-Host 'Processo PID salvato non attivo (pulizia stato).'
      Write-LauncherLog -Root $Root -Message ("Stale app.pid={0}" -f $procId)
    }
  }
  Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
}

# If still listening and owned by planner, stop those only
$pids = @(Get-PortListenerPids -Port $Port)
foreach ($pidVal in $pids) {
  if (Test-IsPlannerOwnedProcess -ProcessId $pidVal -Root $Root) {
    Write-Host ("Arresto processo Planner sulla porta {0} (PID {1})..." -f $Port, $pidVal)
    Stop-ProcessTree -ProcessId $pidVal
    $stopped = $true
    Write-LauncherLog -Root $Root -Message ("Stopped planner listener pid={0}" -f $pidVal)
  } else {
    $cmd = Get-ProcessCommandLine -ProcessId $pidVal
    Write-Host 'Porta 3000 ancora occupata da un''altra applicazione (non interrotta).'
    Write-LauncherLog -Root $Root -Message ("Left foreign listener pid={0} cmd={1}" -f $pidVal, $cmd)
  }
}

Start-Sleep -Milliseconds 500

$stillHealthy = Test-LoginHealthy -Port $Port -TimeoutSec 2
$stillPids = @(Get-PortListenerPids -Port $Port)
$oursLeft = @()
foreach ($pidVal in $stillPids) {
  if (Test-IsPlannerOwnedProcess -ProcessId $pidVal -Root $Root) { $oursLeft += $pidVal }
}

if ($oursLeft.Count -eq 0 -and -not $stillHealthy) {
  if ($stopped) {
    Write-Host 'Planning Tool arrestato.'
  } else {
    Write-Host 'Planning Tool non era in esecuzione.'
  }
  Write-LauncherLog -Root $Root -Message 'LOCAL STOP ok'
  if (-not $NoPause) { cmd /c pause | Out-Null }
  exit 0
}

if ($oursLeft.Count -gt 0) {
  Write-Host 'Arresto incompleto. Riprova STOP-PLANNING-TOOL.cmd'
  Write-LauncherLog -Root $Root -Message ("LOCAL STOP incomplete pids={0}" -f ($oursLeft -join ',')) -Channel 'startup-error'
  if (-not $NoPause) { cmd /c pause | Out-Null }
  exit 1
}

Write-Host 'Planning Tool arrestato.'
Write-LauncherLog -Root $Root -Message 'LOCAL STOP ok'
if (-not $NoPause) { cmd /c pause | Out-Null }
exit 0
