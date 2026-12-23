#Requires -Version 5.1
<#
.SYNOPSIS
  Registra un'attivita' pianificata Windows per avviare l'app all'accesso.
#>
[CmdletBinding()]
param(
  [string]$TaskName = "PlanningTool"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$startScript = Join-Path $PSScriptRoot "start-production.ps1"

$action = New-ScheduledTaskAction `
  -Execute "powershell.exe" `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$startScript`"" `
  -WorkingDirectory $Root

$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Write-Host "Attivita' '$TaskName' registrata: avvio all'accesso di $env:USERNAME." -ForegroundColor Green
Write-Host "Per rimuoverla: .\scripts\remove-startup-task.ps1"
