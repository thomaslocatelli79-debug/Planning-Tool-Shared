#Requires -Version 5.1
<#
.SYNOPSIS
  Crea un collegamento sul Desktop al launcher pilot (exe se presente).
#>
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $Root "PlanningToolLauncher.exe"
$cmd = Join-Path $Root "LAUNCH-PLANNING-TOOL.cmd"
$target = if (Test-Path $exe) { $exe } elseif (Test-Path $cmd) { $cmd } else {
  throw "Manca PlanningToolLauncher.exe / LAUNCH-PLANNING-TOOL.cmd"
}

$desktop = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktop "Planning Tool.lnk"

$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut($shortcutPath)
$sc.TargetPath = $target
$sc.WorkingDirectory = $Root
$sc.WindowStyle = 1
$sc.Description = "Avvia Planning Tool (test automatici se codice cambiato)"
$sc.Save()

Write-Host "Collegamento creato: $shortcutPath -> $target" -ForegroundColor Green
