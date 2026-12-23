# Installation

This document describes a clean installation of Planning Tool from source on Windows for an independent technical recipient.

It does not describe a packaged desktop installer. A packaged installer is not included in this repository.

## System requirements

### Minimum supported

| Requirement | Minimum |
|---|---|
| Operating system | Windows 10 or Windows 11 |
| Shell | Windows PowerShell 5.1 or later |
| Node.js | 20.0.0 or later (`engines.node` in `package.json`) |
| npm | Version bundled with Node.js; install using the committed `package-lock.json` |
| Network | A free TCP port (default `3000`) |

Administrator rights are not required for source installation under the current Windows user account.

### Verified for this repository

The following environment was used for source installation and acceptance checks recorded with this release:

| Component | Verified version |
|---|---|
| Operating system | Windows 10 / Windows 11 |
| Shell | Windows PowerShell 5.1 |
| Node.js | 24.16.0 |
| npm | 11.13.0 |

After installing Node.js, reopen PowerShell and confirm:

```powershell
node -v
npm -v
```

### Disk space

Before starting installation, ensure at least **10 GB** of free space on the volume that will hold the repository, `node_modules`, the production build (`.next`), the SQLite database, logs and backups. This is a practical recommendation for a full dependency install and production build, not a certified minimum enforced by the application.

## Obtain the source

Copy the repository into a local folder. The folder path may contain spaces.

Open PowerShell and change to the repository root, the folder that contains `package.json`.

Do not copy an existing `.env`, database, `node_modules`, `.next` folder or generated Prisma client from another installation.

## Optional session execution policy

If PowerShell blocks local scripts, allow them for the current session only:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

The process-scoped policy applies only to that PowerShell window.

## Recommended installation

The primary recommended method is the Windows installation script. It checks Node.js, installs dependencies from the lockfile, prepares folders, configures `.env` when missing, generates the Prisma client, applies migrations (creating the database), runs the production seed, builds the application and reports whether the chosen port is free.

From the repository root:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\install-windows.ps1
```

### Supported script parameters

| Parameter | Type | Default | Purpose |
|---|---|---|---|
| `-Port` | Integer | `3000` | HTTP port written into a newly created `.env` |
| `-SkipBuild` | Switch | Off | Skip `npm run build` |
| `-SkipSeed` | Switch | Off | Skip `npm run db:seed` |

Examples:

```powershell
.\scripts\install-windows.ps1
.\scripts\install-windows.ps1 -Port 8080
.\scripts\install-windows.ps1 -SkipBuild
.\scripts\install-windows.ps1 -SkipSeed
```

When `.env` already exists, the installer leaves it unchanged. To use a different port on an existing installation, set `PORT` in `.env` manually.

The installer runs `npm ci --include=dev`, then invokes Prisma through the locally installed toolchain after dependencies are present. Existing configuration and databases in this folder are preserved; the production seed does not delete existing records.

## Manual installation

Use the manual sequence when you cannot run the installation script or need to repeat individual steps.

### 1. Install dependencies

```powershell
npm ci --include=dev
```

If the current shell has `NODE_ENV=production`, keep `--include=dev`. Development dependencies are required for Prisma, `tsx`, the production build and the documented test commands.

Do not continue until `npm ci` completes successfully. A partial `node_modules` tree causes missing executables and unpredictable failures.

### 2. Verify the local Prisma CLI

Planning Tool pins Prisma **6.19.3** in `package.json` and `package-lock.json`. Use the repository-local CLI, not a separately downloaded global or newer major version.

```powershell
Test-Path -LiteralPath .\node_modules\.bin\prisma.cmd
.\node_modules\.bin\prisma.cmd --version
```

The version output should report **6.19.3**. If `prisma.cmd` is missing, dependency installation did not complete; remove `node_modules` and run `npm ci --include=dev` again.

### 3. Generate the Prisma client and apply migrations

```powershell
.\node_modules\.bin\prisma.cmd generate
.\node_modules\.bin\prisma.cmd migrate deploy
```

The committed migration history under `prisma/migrations` is required. Do not replace it with an invented schema.

Migrations create `data\planner.db` when `DATABASE_URL` points at the default path in `.env.example`.

### 4. Environment configuration

Copy `.env.example` to `.env` when installing manually. Replace the `SESSION_SECRET` placeholder with at least 32 random characters. The installation script performs this step automatically when `.env` is missing.

| Key | Purpose |
|---|---|
| `DATABASE_URL` | SQLite path, default `file:../data/planner.db` |
| `SESSION_SECRET` | Random session secret |
| `PORT` | HTTP port, default `3000` |
| `HOSTNAME` | Bind address, default `127.0.0.1` |

Optional keys are documented in `.env.example`.

Ensure `data`, `logs` and `backups` folders exist (the installation script creates them automatically).

### 5. Production bootstrap

```powershell
npm run db:seed
```

The production seed creates roles, settings, catalogues and one bootstrap administrator. It does not create suppliers, crews, projects or demonstration users.

If `BOOTSTRAP_ADMIN_PASSWORD` is unset, the seed generates a temporary password and prints it once to the console. There is no fixed production password.

### 6. Production build

```powershell
npm run build
```

### 7. Verify `tsx` for seed scripts

Database seeds are executed with `tsx` from local `devDependencies`:

```powershell
Test-Path -LiteralPath .\node_modules\.bin\tsx.cmd
```

If this file is missing, run `npm ci --include=dev` again.

## Initial administrator access

1. Read the temporary password printed by the production seed, unless `BOOTSTRAP_ADMIN_PASSWORD` was set before the seed ran.
2. Start the application (see below).
3. Open `http://127.0.0.1:3000/login` (or the port configured in `.env`).
4. Sign in as `admin@local.test`.
5. Complete the mandatory password change when prompted.

## Starting and stopping

Start:

```powershell
.\scripts\start-production.ps1
```

The start script reads `PORT` and `HOSTNAME` from `.env`. The default bind address is loopback. When the bind address is loopback, the startup message states that the application is not exposed on the local network.

Only one application server instance is supported. If Planning Tool is already running, the start script reports it and does not start a second process.

Stop:

```powershell
.\scripts\stop-production.ps1
```

This stops the process recorded in `logs\app.pid` when present, or owned listeners on the configured port.

## Optional demonstration data

### Production bootstrap versus demonstration seed

| Command | Purpose |
|---|---|
| `npm run db:seed` | Production bootstrap: roles, settings, catalogues and bootstrap administrator only |
| `npm run db:seed-demo` | Synthetic demonstration data: users, suppliers, crews, sample projects and related records |

The demonstration seed is for isolated evaluation or test databases. **Do not run `npm run db:seed-demo` against an operational production database.**

The demonstration seed does not wipe the database, but it **upserts** demonstration users (including `admin@local.test`) and updates password hashes, roles and related fields. It also adds suppliers, projects and other synthetic records. Re-running it on a database that already contains demonstration projects is partially idempotent for some entities, but it remains unsuitable for live operational data.

### Preparing an isolated demonstration environment

1. Use a separate copy of the repository or a dedicated SQLite file, for example by setting `DATABASE_URL` to `file:../data/demo.db` in `.env` on a disposable installation.
2. Run `npm ci --include=dev`, local Prisma `generate` and `migrate deploy` against that database.
3. Run either the production seed or the demonstration seed as required for the scenario.
4. Start the application only after confirming `.env` points at the isolated database, not at an operational `planner.db`.

Playwright tests use a separate `data/e2e.db` prepared by `scripts/e2e-server.mjs`; that path is not part of production installation.

### Obtaining demonstration credentials safely

The demonstration seed prints account e-mail addresses but **does not print passwords**. For authorised evaluation, consult the demonstration user definitions in `prisma/seed-demo.ts` in your private copy of the source. Do not publish or commit demonstration passwords in documentation or tickets.

For permitted **synthetic** databases only (`data/e2e.db`, `data/soak.db`, or a database file under the system temporary directory), `scripts/reset-credentials.ts` can reset demonstration account passwords. That script is designed not to modify the default installed production database path.

## Troubleshooting

### `ENOSPC` or insufficient disk space

`npm ci` or `npm run build` may fail with `ENOSPC` when the disk is full. Free space on the installation volume (see the disk space recommendation above), remove an incomplete `node_modules` folder if present, then run `npm ci --include=dev` again.

To inspect free space on the current drive in PowerShell:

```powershell
$d = (Get-Location).Drive.Name
Get-PSDrive -Name $d | Select-Object Name, @{N='FreeGB';E={[math]::Round($_.Free/1GB,2)}}
```

### Incomplete `npm ci`

Symptoms include missing packages, failed `prisma generate`, or missing files under `node_modules\.bin`.

Stop any running application server, then reinstall dependencies:

```powershell
.\scripts\stop-production.ps1
Remove-Item -Recurse -Force .\node_modules -ErrorAction SilentlyContinue
npm ci --include=dev
```

Alternatively, `.\scripts\uninstall.ps1` removes `node_modules` and `.next` while preserving `data/`, `backups/` and `logs/` unless you explicitly request data removal.

### Missing local Prisma executable

Confirm the file exists:

```powershell
Test-Path -LiteralPath .\node_modules\.bin\prisma.cmd
```

If the result is `False`, complete `npm ci --include=dev` successfully before running Prisma. Always invoke `.\node_modules\.bin\prisma.cmd` for manual installation steps; do not assume `npx` or `npm exec` will use the pinned version before local installation finishes.

### Missing `tsx` executable

Production and demonstration seeds use `tsx` via `npm run db:seed` and `npm run db:seed-demo`. Verify:

```powershell
Test-Path -LiteralPath .\node_modules\.bin\tsx.cmd
```

Re-run `npm ci --include=dev` if it is missing.

### Unexpected Prisma major version

If `.\node_modules\.bin\prisma.cmd --version` reports a major version other than **6**, remove `node_modules` and reinstall with `npm ci --include=dev`. Do not install Prisma 7 or another major release globally for this repository; migrations and the client are pinned to Prisma 6.19.3.

### Locked `.next` build files

Stop the application before rebuilding:

```powershell
.\scripts\stop-production.ps1
npm run build
```

If files remain locked, ensure no Node process is still serving this project, then remove the build output folder and rebuild:

```powershell
Remove-Item -Recurse -Force .\.next -ErrorAction SilentlyContinue
npm run build
```

`.\scripts\uninstall.ps1` also removes `.next` after stopping the application.

### HTTP port already in use

During installation, `install-windows.ps1` warns when the chosen port is listening. At runtime, `start-production.ps1` refuses to start if another application owns the port.

Either stop the conflicting process, run `.\scripts\stop-production.ps1` when Planning Tool itself is using the port, or change `PORT` in `.env` and use the matching URL (for example `http://127.0.0.1:8080/login`).

To see which process listens on the configured port (default `3000`):

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue |
  Select-Object LocalPort, OwningProcess
```

### Application server already running

If `start-production.ps1` reports that Planning Tool is already running, open the login URL it prints or stop the existing instance:

```powershell
.\scripts\stop-production.ps1
```

Then start again with `.\scripts\start-production.ps1`.

### Other common issues

| Problem | Action |
|---|---|
| `node` is not recognised | Install Node.js 20 or later from [https://nodejs.org](https://nodejs.org) and reopen PowerShell |
| Script execution is blocked | Use process-scoped `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` |
| Login fails after first production seed | Use the password printed during seed, then complete the mandatory password change |
| Database appears empty of projects | Expected after production seed only; use an isolated database for demonstration data |
| `.env` missing at start | Run `.\scripts\install-windows.ps1` or create `.env` from `.env.example` |

## Notes

- Source installation requires Node.js on the target computer.
- Default binding is loopback (`127.0.0.1`).
- Residual Italian labels may still appear in parts of the interface.
- This document does not certify production readiness.