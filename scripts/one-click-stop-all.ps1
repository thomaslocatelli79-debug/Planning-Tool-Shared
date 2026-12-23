#Requires -Version 5.1
<#
.SYNOPSIS
  Arresta Planning Tool.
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
$Port = Get-PlannerPort -Root $Root

Write-Host '========================================'
Write-Host ' STOP ALL - Planning Tool'
Write-Host '========================================'
Write-Host ''
Write-LauncherLog -Root $Root -Message 'STOP-ALL begin'

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'one-click-stop-local.ps1') -Root $Root -NoPause
$r2 = $LASTEXITCODE

Start-Sleep -Milliseconds 600

$loginLeft = Test-LoginHealthy -Port $Port -TimeoutSec 2
$plannerPids = @()
foreach ($pidVal in @(Get-PortListenerPids -Port $Port)) {
  if (Test-IsPlannerOwnedProcess -ProcessId $pidVal -Root $Root) { $plannerPids += $pidVal }
}

Write-Host ''
Write-Host 'Verifica finale:'
if (-not $loginLeft -and $plannerPids.Count -eq 0) {
  Write-Host '  Planning Tool: fermo'
} else {
  Write-Host '  Planning Tool: ANCORA ATTIVO'
}

$ok = (-not $loginLeft -and $plannerPids.Count -eq 0)
if ($ok) {
  Write-Host ''
  Write-Host 'Tutto arrestato.'
  Write-LauncherLog -Root $Root -Message 'STOP-ALL ok'
  if (-not $NoPause) { cmd /c pause | Out-Null }
  exit 0
}

Write-Host ''
Write-Host 'Arresto incompleto. Controlla logs\launcher.log'
Write-LauncherLog -Root $Root -Message ("STOP-ALL incomplete r2={0}" -f $r2) -Channel 'startup-error'
if (-not $NoPause) { cmd /c pause | Out-Null }
exit 1
