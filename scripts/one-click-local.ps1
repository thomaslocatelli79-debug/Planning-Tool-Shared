#Requires -Version 5.1
<#
.SYNOPSIS
  One-click local start for Planning Tool.
  Double-click START-PLANNING-TOOL.cmd -> health check -> browser opens.
#>
[CmdletBinding()]
param(
  [string]$Root = '',
  [switch]$NoPause,
  [switch]$SkipBrowser
)

$ErrorActionPreference = 'Continue'
$scriptDir = $PSScriptRoot
. (Join-Path $scriptDir 'launcher-common.ps1')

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
$loginUrl = "http://127.0.0.1:$Port/login"
$launchedThisRun = $false
$savedPidBefore = Get-SavedAppPid -Root $Root

Write-Host '========================================'
Write-Host ' PLANNING TOOL'
Write-Host '========================================'
Write-Host ''

$lock = Enter-LauncherLock -Root $Root -Name 'local-start'
if (-not $lock) {
  Write-Host "Planning Tool e' gia' in avvio."
  Write-LauncherLog -Root $Root -Message 'Duplicate local start blocked by lock'
  # If already healthy, still try to open browser once
  if (Test-LoginHealthy -Port $Port) {
    if (-not $SkipBrowser) { Open-BrowserOnce -Root $Root -Url $loginUrl | Out-Null }
    Write-Host 'PLANNING TOOL PRONTO'
    Write-Host $loginUrl
    if (-not $NoPause) { cmd /c pause | Out-Null }
    exit 0
  }
  Write-Host 'Attendi qualche secondo e riprova.'
  if (-not $NoPause) { cmd /c pause | Out-Null }
  exit 1
}

try {
  Write-LauncherLog -Root $Root -Message 'LOCAL START begin'

  if (-not (Test-Path -LiteralPath (Join-Path $Root 'package.json'))) {
    Write-Host 'Cartella progetto non valida.'
    Write-LauncherLog -Root $Root -Message 'package.json missing' -Channel 'startup-error'
    exit 1
  }

  if (-not (Test-NodeAvailable)) {
    Write-Host 'Node.js non trovato.'
    Write-LauncherLog -Root $Root -Message 'Node.js non trovato' -Channel 'startup-error'
    exit 1
  }
  Write-LauncherLog -Root $Root -Message ("Node OK {0}" -f (& node -v 2>$null))

  if (-not (Test-NpmCmdAvailable)) {
    Write-Host 'npm non trovato.'
    Write-LauncherLog -Root $Root -Message 'npm.cmd non trovato' -Channel 'startup-error'
    exit 1
  }

  if (-not (Test-Path -LiteralPath (Join-Path $Root '.env'))) {
    Write-Host 'File di configurazione (.env) non trovato.'
    Write-LauncherLog -Root $Root -Message '.env mancante' -Channel 'startup-error'
    exit 1
  }

  if (-not (Test-Path -LiteralPath (Join-Path $Root 'data\planner.db'))) {
    Write-Host 'Database non trovato.'
    Write-LauncherLog -Root $Root -Message 'data\planner.db mancante' -Channel 'startup-error'
    exit 1
  }

  # Build recovery
  if (-not (Test-Path -LiteralPath (Join-Path $Root '.next\BUILD_ID'))) {
    Write-Host 'Build non trovato. Preparazione Planning Tool...'
    Write-LauncherLog -Root $Root -Message 'Build missing - running npm run build'
    $npmCmd = (Get-Command npm.cmd).Source
    $buildOut = Join-Path $logDir 'build-recovery.out.log'
    $buildErr = Join-Path $logDir 'build-recovery.err.log'
    $bp = Start-Process -FilePath $npmCmd -ArgumentList @('run', 'build') `
      -WorkingDirectory $Root -Wait -PassThru `
      -RedirectStandardOutput $buildOut -RedirectStandardError $buildErr -WindowStyle Hidden
    if ($bp.ExitCode -ne 0 -or -not (Test-Path -LiteralPath (Join-Path $Root '.next\BUILD_ID'))) {
      Write-Host 'Impossibile preparare Planning Tool.'
      Write-Host 'Dettagli tecnici in logs\startup-error.log'
      Write-LauncherLog -Root $Root -Message ("Build failed exit={0}" -f $bp.ExitCode) -Channel 'startup-error'
      exit 1
    }
    Write-LauncherLog -Root $Root -Message 'Build recovery OK'
  }

  $ownership = Get-PortOwnership -Root $Root -Port $Port
  Write-LauncherLog -Root $Root -Message ("Port $Port ownership=$ownership")

  if ($ownership -eq 'Foreign') {
    $pids = @(Get-PortListenerPids -Port $Port)
    $detail = @()
    foreach ($pidVal in $pids) {
      $cmd = Get-ProcessCommandLine -ProcessId $pidVal
      $detail += ("PID={0} CMD={1}" -f $pidVal, $cmd)
    }
    Write-Host "Porta 3000 occupata da un'altra applicazione."
    Write-LauncherLog -Root $Root -Message ("Foreign port owner: {0}" -f ($detail -join '; ')) -Channel 'startup-error'
    Write-Host 'Dettagli in logs\startup-error.log'
    exit 1
  }

  if ($ownership -eq 'Planner' -and (Test-LoginHealthy -Port $Port)) {
    Write-Host "Planning Tool e' gia' avviato."
    Write-LauncherLog -Root $Root -Message ("Reuse healthy instance pid={0}" -f (Get-SavedAppPid -Root $Root))
  } else {
    if ($ownership -eq 'Planner' -and -not (Test-LoginHealthy -Port $Port)) {
      Write-Host 'Processo precedente non risponde. Riavvio controllato...'
      Write-LauncherLog -Root $Root -Message 'Unhealthy planner ownership - controlled restart'
      $oldPid = Get-SavedAppPid -Root $Root
      if ($oldPid -gt 0) {
        Stop-ProcessTree -ProcessId $oldPid
      }
      foreach ($pidVal in @(Get-PortListenerPids -Port $Port)) {
        if (Test-IsPlannerOwnedProcess -ProcessId $pidVal -Root $Root) {
          Stop-ProcessTree -ProcessId $pidVal
        }
      }
      $pidFile = Join-Path $logDir 'app.pid'
      if (Test-Path -LiteralPath $pidFile) {
        Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
      }
      Start-Sleep -Seconds 1
    }

    Write-Host 'Avvio in corso...'
    Write-LauncherLog -Root $Root -Message 'Calling start-production.ps1'
    $startScript = Join-Path $scriptDir 'start-production.ps1'
    $spOut = Join-Path $logDir 'start-production.out.log'
    $spErr = Join-Path $logDir 'start-production.err.log'
    $sp = Start-Process -FilePath 'powershell.exe' `
      -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $startScript) `
      -WorkingDirectory $Root `
      -PassThru -WindowStyle Hidden `
      -RedirectStandardOutput $spOut `
      -RedirectStandardError $spErr
    $deadline = (Get-Date).AddSeconds(180)
    while (-not $sp.HasExited -and (Get-Date) -lt $deadline) {
      Start-Sleep -Milliseconds 250
      try { $sp.Refresh() } catch { break }
    }
    if (-not $sp.HasExited) {
      Write-LauncherLog -Root $Root -Message 'start-production.ps1 still running after timeout - checking health' -Channel 'startup-error'
    }
    $spExit = 0
    try { if ($sp.HasExited) { $spExit = [int]$sp.ExitCode } } catch { $spExit = 0 }
    $launchedThisRun = $true
    Write-LauncherLog -Root $Root -Message ("start-production.ps1 exit={0}" -f $spExit)

    if ($spExit -ne 0) {
      if (-not (Test-LoginHealthy -Port $Port)) {
        Write-Host 'Impossibile avviare Planning Tool.'
        Write-Host 'Dettagli in logs\startup-error.log'
        Write-LauncherLog -Root $Root -Message 'start-production failed and login unhealthy' -Channel 'startup-error'
        exit 1
      }
    }
  }

  Write-Host 'Verifica applicazione...'
  $ok = Wait-LoginHealthy -Port $Port -TimeoutSec 60
  if (-not $ok) {
    Write-Host 'Impossibile avviare Planning Tool.'
    Write-Host 'Dettagli in logs\startup-error.log'
    Write-LauncherLog -Root $Root -Message 'Login health check failed after startup window' -Channel 'startup-error'
    if ($launchedThisRun) {
      $newPid = Get-SavedAppPid -Root $Root
      if ($newPid -gt 0 -and $newPid -ne $savedPidBefore) {
        Write-LauncherLog -Root $Root -Message ("Stopping failed launch pid={0}" -f $newPid)
        Stop-ProcessTree -ProcessId $newPid
        $pidFile = Join-Path $logDir 'app.pid'
        if (Test-Path -LiteralPath $pidFile) {
          Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
        }
      }
    }
    exit 1
  }

  $appPid = Get-SavedAppPid -Root $Root
  Write-LauncherLog -Root $Root -Message ("Login healthy NodePid={0} url={1}" -f $appPid, $loginUrl)

  if (-not $SkipBrowser) {
    Open-BrowserOnce -Root $Root -Url $loginUrl | Out-Null
  }

  Write-Host ''
  Write-Host '========================================'
  Write-Host ' PLANNING TOOL PRONTO'
  Write-Host '========================================'
  Write-Host $loginUrl
  Write-Host '========================================'
  Write-LauncherLog -Root $Root -Message 'LOCAL START ready'
  exit 0
}
finally {
  Exit-LauncherLock -LockPath $lock
}
