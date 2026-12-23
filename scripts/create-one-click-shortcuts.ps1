#Requires -Version 5.1
<#
.SYNOPSIS
  Crea il collegamento Desktop per Planning Tool.
#>
[CmdletBinding()]
param(
  [string]$Root = '',
  [switch]$NoPause
)

$ErrorActionPreference = 'Stop'

if (-not $Root) {
  $Root = Split-Path -Parent $PSScriptRoot
}

$localCmd = Join-Path $Root 'START-PLANNING-TOOL.cmd'

if (-not (Test-Path -LiteralPath $localCmd)) {
  Write-Host 'START-PLANNING-TOOL.cmd non trovato.'
  if (-not $NoPause) { cmd /c pause | Out-Null }
  exit 1
}

$desktop = [Environment]::GetFolderPath('Desktop')
$wsh = New-Object -ComObject WScript.Shell

$sc1 = $wsh.CreateShortcut((Join-Path $desktop 'Planning Tool.lnk'))
$sc1.TargetPath = $localCmd
$sc1.WorkingDirectory = $Root
$sc1.WindowStyle = 1
$sc1.Description = 'Avvia Planning Tool'
$sc1.Save()
Write-Host ("Creato: {0}" -f (Join-Path $desktop 'Planning Tool.lnk'))

Write-Host ''
Write-Host 'Collegamento Desktop pronto.'
if (-not $NoPause) { cmd /c pause | Out-Null }
exit 0
