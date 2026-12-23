#Requires -Version 5.1
<#
.SYNOPSIS
  Rimuove l'attivita' pianificata di avvio automatico.
#>
[CmdletBinding()]
param(
  [string]$TaskName = "PlanningTool"
)

$ErrorActionPreference = "Stop"
$existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($existing) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Host "Attivita' '$TaskName' rimossa." -ForegroundColor Green
} else {
  Write-Host "Nessuna attivita' '$TaskName' da rimuovere."
}
