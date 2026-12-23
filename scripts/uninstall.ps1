#Requires -Version 5.1
<#
.SYNOPSIS
  Disinstalla i componenti runtime (non cancella i dati salvo richiesta esplicita).
#>
[CmdletBinding()]
param(
  [switch]$RemoveData
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

Write-Host "Disinstallazione Planning Tool..." -ForegroundColor Yellow
& (Join-Path $PSScriptRoot "remove-startup-task.ps1") -ErrorAction SilentlyContinue
& (Join-Path $PSScriptRoot "stop-production.ps1") -ErrorAction SilentlyContinue

$nodeModules = Join-Path $Root "node_modules"
$nextDir = Join-Path $Root ".next"
if (Test-Path $nodeModules) {
  Remove-Item $nodeModules -Recurse -Force
  Write-Host "Rimossa cartella node_modules"
}
if (Test-Path $nextDir) {
  Remove-Item $nextDir -Recurse -Force
  Write-Host "Rimossa cartella .next"
}

if ($RemoveData) {
  $confirm = Read-Host "Confermi la cancellazione di data, backups e logs? Digita ELIMINA"
  if ($confirm -eq "ELIMINA") {
    foreach ($folder in @("data", "backups", "logs")) {
      $path = Join-Path $Root $folder
      if (Test-Path $path) {
        Remove-Item $path -Recurse -Force
        Write-Host "Rimossa cartella $folder"
      }
    }
  } else {
    Write-Host "Dati conservati."
  }
} else {
  Write-Host "I dati in data/, backups/ e logs/ sono stati conservati."
  Write-Host "Per eliminarli: .\scripts\uninstall.ps1 -RemoveData"
}

Write-Host "Disinstallazione completata." -ForegroundColor Green
