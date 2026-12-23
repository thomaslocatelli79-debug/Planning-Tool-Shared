#Requires -Version 5.1
<#
.SYNOPSIS
  Avvia Planning Tool in modalita' production. Il bind predefinito e' 127.0.0.1.
  Usa npm.cmd (non npm.ps1) per evitare blocchi ExecutionPolicy.
  Singolo processo Node obbligatorio (mutex capacita' process-local).
#>
[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$logDir = Join-Path $Root "logs"
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
$startupError = Join-Path $logDir "startup-error.log"
$launcherLog = Join-Path $logDir "launcher.log"

function Write-StartupError([string]$Message) {
  $line = "$(Get-Date -Format o) $Message"
  Add-Content -Path $startupError -Value $line -Encoding UTF8
  Add-Content -Path $launcherLog -Value ("[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message) -Encoding UTF8
  Write-Host $Message -ForegroundColor Red
}

function Write-LaunchInfo([string]$Message) {
  Add-Content -Path $launcherLog -Value ("[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message) -Encoding UTF8
}

function Test-LoginOk([int]$Port) {
  try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/login" -UseBasicParsing -TimeoutSec 4 -MaximumRedirection 5
    return ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500)
  } catch {
    try {
      $r2 = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/" -UseBasicParsing -TimeoutSec 4 -MaximumRedirection 5
      return ($r2.StatusCode -ge 200 -and $r2.StatusCode -lt 500)
    } catch {
      return $false
    }
  }
}

try {
  if (-not (Test-Path (Join-Path $Root ".env"))) {
    throw "File .env mancante. Esegui prima .\scripts\install-windows.ps1"
  }
  if (-not (Test-Path (Join-Path $Root "data\planner.db"))) {
    throw "Database data\planner.db non trovato."
  }

  $envContent = Get-Content (Join-Path $Root ".env")
  $dbLine = $envContent | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
  if (-not $dbLine) { throw "DATABASE_URL assente in .env" }
  if ($dbLine -match 'audit-|e2e\.db|test\.db') {
    throw "DATABASE_URL punta a un database di test/audit. Deve essere file:../data/planner.db"
  }
  $secretLine = $envContent | Where-Object { $_ -match '^SESSION_SECRET=' } | Select-Object -First 1
  if (-not $secretLine -or ($secretLine -replace '^SESSION_SECRET=', '').Trim('"').Length -lt 16) {
    throw "SESSION_SECRET assente o troppo corto in .env"
  }

  $portLine = $envContent | Where-Object { $_ -match '^PORT=' } | Select-Object -First 1
  $Port = if ($portLine) { [int]($portLine -replace '^PORT=', '') } else { 3000 }

  $hostLine = $envContent | Where-Object { $_ -match '^HOSTNAME=' } | Select-Object -First 1
  $BindHost = if ($hostLine) { ($hostLine -replace '^HOSTNAME=', '').Trim().Trim('"') } else { "127.0.0.1" }
  if (-not $BindHost) { $BindHost = "127.0.0.1" }

  $npmCmdInfo = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if (-not $npmCmdInfo) { throw "npm.cmd non trovato nel PATH (evitare npm.ps1)." }
  $npmCmd = $npmCmdInfo.Source

  if (-not (Test-Path (Join-Path $Root ".next\BUILD_ID"))) {
    Write-Host "Build non trovato. Preparazione Planning Tool..." -ForegroundColor Yellow
    Write-LaunchInfo "Build missing - npm run build"
    & $npmCmd run build
    if ($LASTEXITCODE -ne 0) { throw "Build non riuscita." }
  }

  # Planning Tool production must run as ONE Node process.
  $pidFile = Join-Path $logDir "app.pid"
  if (Test-Path $pidFile) {
    $oldPid = 0
    try { $oldPid = [int]((Get-Content $pidFile -Raw).Trim()) } catch { $oldPid = 0 }
    if ($oldPid -gt 0) {
      $alive = Get-Process -Id $oldPid -ErrorAction SilentlyContinue
      if ($alive) {
        if (Test-LoginOk -Port $Port) {
          Write-Host "Planning Tool e' gia' in esecuzione (PID $oldPid)." -ForegroundColor Yellow
          Write-Host "Un solo processo Node e' consentito. Apri http://127.0.0.1:$Port/login" -ForegroundColor Yellow
          Write-LaunchInfo "Reuse existing PID $oldPid (healthy)"
          exit 0
        }
        Write-LaunchInfo "Stale/unhealthy PID $oldPid - will not start second instance while process lives on port"
      } else {
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
      }
    } else {
      Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
  }

  $existing = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  if ($existing) {
    if (Test-LoginOk -Port $Port) {
      Write-Host "Planning Tool e' gia' in esecuzione sulla porta $Port." -ForegroundColor Yellow
      Write-Host "Apri http://127.0.0.1:$Port/login" -ForegroundColor Yellow
      Write-LaunchInfo "Port $Port already healthy Planner"
      exit 0
    }
    $ownerPid = ($existing | Select-Object -First 1).OwningProcess
    $ownerCmd = ""
    try {
      $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$ownerPid" -ErrorAction SilentlyContinue
      if ($cim) { $ownerCmd = [string]$cim.CommandLine }
    } catch { }
    Write-LaunchInfo "Port $Port foreign/unhealthy owner PID=$ownerPid CMD=$ownerCmd"
    throw "Porta $Port occupata da un'altra applicazione."
  }

  if (Test-Path $pidFile) {
    $oldPid2 = 0
    try { $oldPid2 = [int]((Get-Content $pidFile -Raw).Trim()) } catch { $oldPid2 = 0 }
    if ($oldPid2 -gt 0 -and (Get-Process -Id $oldPid2 -ErrorAction SilentlyContinue)) {
      Write-Host "Planning Tool e' gia' in esecuzione (PID $oldPid2)." -ForegroundColor Yellow
      Write-LaunchInfo "Blocked second start; PID $oldPid2 still alive"
      exit 0
    }
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  }

  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $outLog = Join-Path $logDir "app-$stamp.out.log"
  $errLog = Join-Path $logDir "app-$stamp.err.log"

  Write-Host "Avvio Planning Tool sulla porta $Port ($BindHost) - singolo processo..." -ForegroundColor Cyan
  Write-LaunchInfo "Starting npm run start"
  $env:HOSTNAME = $BindHost
  $env:PORT = "$Port"
  $env:NODE_ENV = "production"

  # Wrapper so output is logged and process is started with UseShellExecute
  # (detached from parent console — critical for cmd.exe /c one-click launchers).
  $wrap = Join-Path $logDir 'run-production-once.cmd'
  $wrapBody = @"
@echo off
cd /d "$Root"
set HOSTNAME=$BindHost
set PORT=$Port
set NODE_ENV=production
"$npmCmd" run start > "$outLog" 2> "$errLog"
"@
  Set-Content -LiteralPath $wrap -Value $wrapBody -Encoding ASCII

  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $wrap
  $psi.WorkingDirectory = $Root
  $psi.UseShellExecute = $true
  $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
  $proc = [System.Diagnostics.Process]::Start($psi)
  if (-not $proc) { throw "Impossibile avviare il processo Node." }

  Set-Content -Path $pidFile -Value $proc.Id -Encoding ASCII
  Write-LaunchInfo "Started production wrapper PID $($proc.Id)"

  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 1
    if (Test-LoginOk -Port $Port) { $ready = $true; break }
    if ($proc.HasExited) { break }
  }

  if (-not $ready) {
    $errTail = ""
    if (Test-Path $errLog) { $errTail = Get-Content $errLog -Raw -ErrorAction SilentlyContinue }
    try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch { }
    # also try children
    Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
      Where-Object { $_.ParentProcessId -eq $proc.Id } |
      ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    throw "Avvio fallito: http://127.0.0.1:$Port/login non risponde. Dettagli: $errTail"
  }

  $localIp = (
    Get-NetIPAddress -AddressFamily IPv4 |
      Where-Object { $_.IPAddress -notlike '127.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
      Select-Object -First 1 -ExpandProperty IPAddress
  )
  if (-not $localIp) { $localIp = "IP-DELLA-RETE" }

  Write-Host "Applicazione avviata (PID $($proc.Id))." -ForegroundColor Green
  Write-Host "URL locale:  http://127.0.0.1:$Port/login"
  if ($BindHost -eq "127.0.0.1" -or $BindHost -eq "localhost" -or $BindHost -eq "::1") {
    Write-Host "Bind: $BindHost (solo loopback). L'applicazione non e' esposta sulla rete locale."
  } else {
    Write-Host "Bind: $BindHost"
    Write-Host "URL di rete: http://${localIp}:$Port/login"
    Write-Host "Attenzione: l'applicazione e' in ascolto oltre il loopback. Usare solo su rete autorizzata."
  }
  Write-Host "Log: $outLog"
  Write-Host "Per arrestare: STOP-PLANNING-TOOL.cmd"
  Write-LaunchInfo "Production start ready PID=$($proc.Id)"
  exit 0
} catch {
  Write-StartupError $_.Exception.Message
  exit 1
}
