#Requires -Version 5.1
<#
.SYNOPSIS
  Installs Planning Tool from source on a Windows PC.

.DESCRIPTION
  Checks Node.js and npm, installs dependencies from the committed lockfile,
  creates .env with a random session secret when missing, prepares data/logs/backups,
  applies Prisma migrations, runs the production seed, creates a production build
  and prints local access URLs. Existing configuration and databases are preserved.
#>
[CmdletBinding()]
param(
  [int]$Port = 3000,
  [switch]$SkipBuild,
  [switch]$SkipSeed
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $Root

function Write-Step([string]$Message) {
  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Get-NativeCommand([string]$Name) {
  $command = Get-Command $Name -ErrorAction SilentlyContinue
  if (-not $command) {
    throw "Command '$Name' was not found. Install Node.js LTS from https://nodejs.org and reopen PowerShell."
  }
  return $command.Source
}

function Invoke-Native([string]$FilePath, [string[]]$ArgumentList, [string]$FailureMessage) {
  # Windows PowerShell 5.1 turns native stderr into error records. npm writes
  # warnings to stderr, so Stop would abort a successful install.
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    & $FilePath @ArgumentList
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }
  if ($code -ne 0) {
    throw $FailureMessage
  }
}

function Clear-InheritedInstallEnvironment {
  foreach ($name in @(
      "DATABASE_URL",
      "SESSION_SECRET",
      "BOOTSTRAP_ADMIN_PASSWORD",
      "HOSTNAME",
      "PORT",
      "NODE_ENV"
    )) {
    $existing = [Environment]::GetEnvironmentVariable($name, "Process")
    if ($null -ne $existing -and $existing -ne "") {
      Write-Warning "Ignoring inherited process variable $name so installation uses this folder only."
      Remove-Item -Path "Env:$name" -ErrorAction SilentlyContinue
    }
  }
}

function Write-Utf8NoBom([string]$Path, [string]$Content) {
  $encoding = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllText($Path, $Content, $encoding)
}

Write-Host "Planning Tool - Windows source installation" -ForegroundColor Green
Write-Host "Project folder: $Root"

Clear-InheritedInstallEnvironment

Write-Step "Check Node.js and npm"
$nodeCmd = Get-NativeCommand "node.exe"
$npmCmd = Get-NativeCommand "npm.cmd"
$npxCmd = Get-NativeCommand "npx.cmd"
$nodeVersion = (& $nodeCmd -v).Trim()
Write-Host "Node.js found: $nodeVersion"
if ($nodeVersion -notmatch '^v(\d+)\.') {
  throw "Unable to read the Node.js version."
}
$nodeMajor = [int]$Matches[1]
if ($nodeMajor -lt 20) {
  throw "Node.js 20 or later is required. Current version: $nodeVersion"
}

Write-Step "Create data, logs and backups folders"
@(
  (Join-Path $Root "data"),
  (Join-Path $Root "logs"),
  (Join-Path $Root "backups")
) | ForEach-Object {
  if (-not (Test-Path -LiteralPath $_)) {
    New-Item -ItemType Directory -Path $_ | Out-Null
    Write-Host "Created: $_"
  } else {
    Write-Host "Already present: $_"
  }
}

Write-Step "Configure .env"
$envPath = Join-Path $Root ".env"
$examplePath = Join-Path $Root ".env.example"
$placeholder = "REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_32_CHARS"
if (-not (Test-Path -LiteralPath $envPath)) {
  if (-not (Test-Path -LiteralPath $examplePath)) {
    throw "File .env.example is missing from this source tree."
  }
  $bytes = New-Object byte[] 48
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try {
    $rng.GetBytes($bytes)
  } finally {
    $rng.Dispose()
  }
  $secret = ([Convert]::ToBase64String($bytes) -replace '[^a-zA-Z0-9]', 'X')
  $content = [System.IO.File]::ReadAllText($examplePath)
  if ($content -notmatch [regex]::Escape($placeholder)) {
    throw ".env.example does not contain the expected SESSION_SECRET placeholder."
  }
  $content = $content.Replace($placeholder, $secret)
  $content = [regex]::Replace($content, '(?m)^PORT=\d+', "PORT=$Port")
  Write-Utf8NoBom -Path $envPath -Content $content
  Write-Host "Created .env with a random SESSION_SECRET and port $Port."
} else {
  Write-Host ".env already present: left unchanged."
}

Write-Step "Install npm dependencies"
$lockfile = Join-Path $Root "package-lock.json"
if (Test-Path -LiteralPath $lockfile) {
  Invoke-Native -FilePath $npmCmd -ArgumentList @("ci", "--include=dev") -FailureMessage "npm ci failed."
} else {
  Invoke-Native -FilePath $npmCmd -ArgumentList @("install") -FailureMessage "npm install failed."
}

Write-Step "Generate Prisma client and apply migrations"
Invoke-Native -FilePath $npxCmd -ArgumentList @("prisma", "generate") -FailureMessage "prisma generate failed."
Invoke-Native -FilePath $npxCmd -ArgumentList @("prisma", "migrate", "deploy") -FailureMessage "prisma migrate deploy failed."

$dbPath = Join-Path $Root "data\planner.db"
if (-not (Test-Path -LiteralPath $dbPath)) {
  throw "Database data\planner.db was not created."
}

if (-not $SkipSeed) {
  Write-Step "Production seed (roles, settings, catalogues, bootstrap administrator)"
  Invoke-Native -FilePath $npmCmd -ArgumentList @("run", "db:seed") -FailureMessage "Production seed failed."
  Write-Host "Seed completed. Existing records are not deleted."
  Write-Host "If a new administrator was created, copy the temporary password shown above immediately." -ForegroundColor Yellow
}

if (-not $SkipBuild) {
  Write-Step "Production build"
  Invoke-Native -FilePath $npmCmd -ArgumentList @("run", "build") -FailureMessage "Production build failed."
}

Write-Step "Check port $Port"
try {
  $inUse = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  if ($inUse) {
    Write-Warning "Port $Port is already in use. Free it or change PORT in .env."
  } else {
    Write-Host "Port $Port is free."
  }
} catch {
  Write-Warning "Port check was skipped: $($_.Exception.Message)"
}

Write-Host ""
Write-Host "Installation completed." -ForegroundColor Green
Write-Host ""
Write-Host "Start the application:"
Write-Host "  .\scripts\start-production.ps1"
Write-Host ""
Write-Host "Local URL: http://127.0.0.1:$Port"
Write-Host ""
Write-Host "Bootstrap administrator: admin@local.test"
Write-Host "Password: value of BOOTSTRAP_ADMIN_PASSWORD, otherwise generated during seed."
Write-Host "A password change is required at first sign-in."
Write-Host "Do not run npm run db:seed-demo against a production database."
Write-Host "Optional Windows startup task: .\scripts\register-startup-task.ps1"
Write-Host "Optional secondary backup path: set BACKUP_SECONDARY_PATH in .env"
Write-Host "LAN access is optional. The default bind address is loopback unless HOSTNAME is changed."
