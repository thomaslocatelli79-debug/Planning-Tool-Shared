#Requires -Version 5.1
<#
.SYNOPSIS
  Shared functions for the local Planning Tool launcher and stop scripts.
  No application business logic.
#>

function Get-PlannerRoot {
  param([string]$Hint)
  if ($Hint -and (Test-Path -LiteralPath (Join-Path $Hint 'package.json'))) {
    return (Resolve-Path -LiteralPath $Hint).Path
  }
  if ($PSScriptRoot) {
    $candidate = Split-Path -Parent $PSScriptRoot
    if (Test-Path -LiteralPath (Join-Path $candidate 'package.json')) {
      return $candidate
    }
  }
  throw 'Cartella progetto non valida.'
}

function Ensure-LogDir {
  param([string]$Root)
  $logDir = Join-Path $Root 'logs'
  if (-not (Test-Path -LiteralPath $logDir)) {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
  }
  return $logDir
}

function Write-LauncherLog {
  param(
    [string]$Root,
    [string]$Message,
    [ValidateSet('launcher', 'startup-error', 'remote-test')]
    [string]$Channel = 'launcher'
  )
  $logDir = Ensure-LogDir -Root $Root
  $file = switch ($Channel) {
    'startup-error' { Join-Path $logDir 'startup-error.log' }
    'remote-test' { Join-Path $logDir 'remote-test.log' }
    default { Join-Path $logDir 'launcher.log' }
  }
  $line = '[{0}] {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
  Add-Content -LiteralPath $file -Value $line -Encoding UTF8
}

function Get-PlannerPort {
  param([string]$Root)
  $envPath = Join-Path $Root '.env'
  $Port = 3000
  if (Test-Path -LiteralPath $envPath) {
    $portLine = Get-Content -LiteralPath $envPath -ErrorAction SilentlyContinue |
      Where-Object { $_ -match '^PORT=' } |
      Select-Object -First 1
    if ($portLine) {
      $raw = ($portLine -replace '^PORT=', '').Trim().Trim('"')
      if ($raw -match '^\d+$') { $Port = [int]$raw }
    }
  }
  return $Port
}

function Test-LoginHealthy {
  param(
    [int]$Port = 3000,
    [int]$TimeoutSec = 4
  )
  $uris = @(
    "http://127.0.0.1:$Port/login",
    "http://127.0.0.1:$Port/"
  )
  foreach ($uri in $uris) {
    try {
      $r = Invoke-WebRequest -Uri $uri -UseBasicParsing -TimeoutSec $TimeoutSec -MaximumRedirection 5
      if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500) { return $true }
    } catch {
      # continue
    }
  }
  return $false
}

function Wait-LoginHealthy {
  param(
    [int]$Port = 3000,
    [int]$TimeoutSec = 60
  )
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (Test-LoginHealthy -Port $Port) { return $true }
    Start-Sleep -Seconds 1
  }
  return $false
}

function Get-PortListenerPids {
  param([int]$Port)
  $pids = @()
  # Prefer netstat first (Get-NetTCPConnection can be very slow on some Windows hosts)
  try {
    $lines = netstat -ano 2>$null | Select-String -Pattern (":{0}\s+" -f $Port)
    foreach ($m in @($lines)) {
      if ($m.Line -match 'LISTENING\s+(\d+)\s*$') {
        $pidVal = [int]$Matches[1]
        if ($pids -notcontains $pidVal) { $pids += $pidVal }
      }
    }
  } catch { }
  if ($pids.Count -eq 0) {
    try {
      $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
      foreach ($c in @($conns)) {
        if ($c.OwningProcess -and ($pids -notcontains $c.OwningProcess)) {
          $pids += [int]$c.OwningProcess
        }
      }
    } catch { }
  }
  return $pids
}

function Get-ProcessCommandLine {
  param([int]$ProcessId)
  try {
    $p = Get-CimInstance Win32_Process -Filter ("ProcessId={0}" -f $ProcessId) -ErrorAction SilentlyContinue
    if ($p) { return [string]$p.CommandLine }
  } catch { }
  return $null
}

function Test-IsPlannerOwnedProcess {
  param(
    [int]$ProcessId,
    [string]$Root
  )
  $proc = Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
  if (-not $proc) { return $false }

  $cmd = Get-ProcessCommandLine -ProcessId $ProcessId
  $rootNorm = $Root.TrimEnd('\')
  $rootAlt = $rootNorm -replace '\\', '/'
  if ($cmd) {
    if (($cmd -like ("*{0}*" -f $rootNorm)) -or ($cmd -like ("*{0}*" -f $rootAlt))) {
      return $true
    }
  }

  $pidFile = Join-Path $Root 'logs\app.pid'
  if (Test-Path -LiteralPath $pidFile) {
    $saved = 0
    try { $saved = [int]((Get-Content -LiteralPath $pidFile -Raw).Trim()) } catch { $saved = 0 }
    if ($saved -gt 0) {
      if ($saved -eq $ProcessId) { return $true }
      # Walk parents up to saved npm PID (node/next child)
      try {
        $cursor = $ProcessId
        for ($i = 0; $i -lt 8; $i++) {
          $p = Get-CimInstance Win32_Process -Filter ("ProcessId={0}" -f $cursor) -ErrorAction SilentlyContinue
          if (-not $p) { break }
          if ([int]$p.ParentProcessId -eq $saved) { return $true }
          if ([int]$p.ProcessId -eq $saved) { return $true }
          $cursor = [int]$p.ParentProcessId
          if ($cursor -le 0) { break }
        }
      } catch { }
    }
  }
  return $false
}

function Get-PortOwnership {
  <#
    Returns: Free | Planner | Foreign
  #>
  param(
    [string]$Root,
    [int]$Port
  )
  $pids = @(Get-PortListenerPids -Port $Port)
  if ($pids.Count -eq 0) {
    if (Test-LoginHealthy -Port $Port) { return 'Planner' }
    return 'Free'
  }
  if (Test-LoginHealthy -Port $Port) { return 'Planner' }
  foreach ($pidVal in $pids) {
    if (Test-IsPlannerOwnedProcess -ProcessId $pidVal -Root $Root) {
      # our process but not healthy yet / failing
      return 'Planner'
    }
  }
  return 'Foreign'
}

function Test-NodeAvailable {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { return $false }
  try {
    $v = & node -v 2>$null
    return [bool]$v
  } catch {
    return $false
  }
}

function Test-NpmCmdAvailable {
  $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
  return [bool]$npm
}

function Open-BrowserOnce {
  param(
    [string]$Root,
    [string]$Url,
    [int]$CooldownSec = 8
  )
  $logDir = Ensure-LogDir -Root $Root
  $marker = Join-Path $logDir 'browser-open.marker'
  $now = Get-Date
  if (Test-Path -LiteralPath $marker) {
    try {
      $prev = Get-Content -LiteralPath $marker -Raw -ErrorAction SilentlyContinue
      if ($prev) {
        $parts = $prev.Trim() -split '\|'
        if ($parts.Count -ge 2 -and $parts[1] -eq $Url) {
          $prevTime = [datetime]::Parse($parts[0])
          if (($now - $prevTime).TotalSeconds -lt $CooldownSec) {
            Write-LauncherLog -Root $Root -Message ("Browser open skipped (cooldown) url={0}" -f $Url)
            return $false
          }
        }
      }
    } catch { }
  }
  try {
    Start-Process $Url | Out-Null
    Set-Content -LiteralPath $marker -Value ("{0}|{1}" -f $now.ToString('o'), $Url) -Encoding ASCII
    Write-LauncherLog -Root $Root -Message ("Browser opened url={0}" -f $Url)
    return $true
  } catch {
    Write-LauncherLog -Root $Root -Message ("Browser open failed: {0}" -f $_.Exception.Message) -Channel 'startup-error'
    return $false
  }
}

function Enter-LauncherLock {
  param(
    [string]$Root,
    [string]$Name,
    [int]$StaleSec = 90
  )
  $logDir = Ensure-LogDir -Root $Root
  $lockPath = Join-Path $logDir ("{0}.lock" -f $Name)
  if (Test-Path -LiteralPath $lockPath) {
    try {
      $raw = Get-Content -LiteralPath $lockPath -Raw -ErrorAction SilentlyContinue
      $lockPid = 0
      $lockTime = $null
      if ($raw -match 'pid=(\d+)') { $lockPid = [int]$Matches[1] }
      if ($raw -match 'at=(.+)$') {
        try { $lockTime = [datetime]::Parse($Matches[1].Trim()) } catch { }
      }
      $holderAlive = $false
      if ($lockPid -gt 0) {
        $holderAlive = [bool](Get-Process -Id $lockPid -ErrorAction SilentlyContinue)
      }
      $staleByTime = $true
      if ($lockTime) {
        $staleByTime = ((Get-Date) - $lockTime).TotalSeconds -gt $StaleSec
      }
      if ($holderAlive -and -not $staleByTime) {
        return $null
      }
      Remove-Item -LiteralPath $lockPath -Force -ErrorAction SilentlyContinue
    } catch {
      Remove-Item -LiteralPath $lockPath -Force -ErrorAction SilentlyContinue
    }
  }
  $content = "pid={0}`nat={1}" -f $PID, (Get-Date).ToString('o')
  Set-Content -LiteralPath $lockPath -Value $content -Encoding ASCII
  return $lockPath
}

function Exit-LauncherLock {
  param([string]$LockPath)
  if ($LockPath -and (Test-Path -LiteralPath $LockPath)) {
    Remove-Item -LiteralPath $LockPath -Force -ErrorAction SilentlyContinue
  }
}

function Stop-ProcessTree {
  param([int]$ProcessId)
  # Prefer targeted WMI filter over enumerating all processes
  try {
    $children = Get-CimInstance Win32_Process -Filter ("ParentProcessId={0}" -f $ProcessId) -ErrorAction SilentlyContinue
    foreach ($child in @($children)) {
      Stop-ProcessTree -ProcessId ([int]$child.ProcessId)
    }
  } catch { }
  try {
    Stop-Process -Id $ProcessId -Force -ErrorAction Stop
  } catch { }
}

function Get-SavedAppPid {
  param([string]$Root)
  $pidFile = Join-Path $Root 'logs\app.pid'
  if (-not (Test-Path -LiteralPath $pidFile)) { return 0 }
  try {
    $v = [int]((Get-Content -LiteralPath $pidFile -Raw).Trim())
    if ($v -gt 0 -and (Get-Process -Id $v -ErrorAction SilentlyContinue)) { return $v }
  } catch { }
  return 0
}

function Copy-UrlToClipboard {
  param([string]$Url)
  try {
    Set-Clipboard -Value $Url -ErrorAction Stop
    return $true
  } catch {
    try {
      $job = Start-Job -ScriptBlock { param($u) Set-Clipboard -Value $u } -ArgumentList $Url
      if (Wait-Job $job -Timeout 3) {
        $ok = ($job.State -eq 'Completed')
        Remove-Job $job -Force -ErrorAction SilentlyContinue
        return $ok
      }
      Stop-Job $job -ErrorAction SilentlyContinue
      Remove-Job $job -Force -ErrorAction SilentlyContinue
    } catch { }
    return $false
  }
}
