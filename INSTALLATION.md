# Installation

This document describes a clean installation of Planning Tool from source on Windows.

It does not describe a packaged desktop installer. A packaged installer is not included in this repository.

## Required software

- Windows 10 or Windows 11
- Windows PowerShell 5.1 or later
- Node.js 20 or later from [https://nodejs.org](https://nodejs.org)
- npm, included with Node.js

The following environment was used for the source installation checks recorded with this repository:

- Windows 10 / Windows 11
- Windows PowerShell 5.1
- Node.js 24.16.0
- npm 11.13.0

Reopen PowerShell after installing Node.js, then verify:

```powershell
node -v
npm -v
```

Normal installation uses the current Windows user account. Administrator rights are not required for source installation.

## Obtain the source

Copy the repository into a local folder. The folder path may contain spaces.

Open PowerShell and change to the repository root, the folder that contains `package.json`.

Do not copy an existing `.env`, database, `node_modules`, `.next` folder or generated Prisma client from another installation.

## Optional session execution policy

If PowerShell blocks local scripts, allow them for the current session only:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

## Dependency installation

The recommended path is:

```powershell
.\scripts\install-windows.ps1
```

The installer runs `npm ci --include=dev` from the committed lockfile.

Manual equivalent:

```powershell
npm ci --include=dev
```

If the current shell has `NODE_ENV=production`, keep `--include=dev`. Development tools are required for the documented build and test commands.

## Environment configuration

The committed template is `.env.example`. Real `.env` files stay untracked.

The installer creates `.env` from the template when `.env` is missing and replaces the `SESSION_SECRET` placeholder with a random value. An existing `.env` is left unchanged.

| Key | Purpose |
|---|---|
| `DATABASE_URL` | SQLite path, default `file:../data/planner.db` |
| `SESSION_SECRET` | Random session secret |
| `PORT` | HTTP port, default `3000` |
| `HOSTNAME` | Bind address, default `127.0.0.1` |

Optional keys are documented in `.env.example`.

## Prisma generation and migrations

```powershell
npx prisma generate
npx prisma migrate deploy
```

The committed migration history is required for installation. Do not invent a replacement schema.

## Production bootstrap

```powershell
npm run db:seed
```

The production seed creates roles, settings, catalogues and one bootstrap administrator. It does not create operational projects or demonstration users.

If `BOOTSTRAP_ADMIN_PASSWORD` is unset, the seed generates a temporary password and prints it once. There is no fixed production password.

## Initial administrator access

1. Read the temporary password printed by the production seed, unless `BOOTSTRAP_ADMIN_PASSWORD` was set before the seed ran.
2. Start the application.
3. Open `http://127.0.0.1:3000/login`.
4. Sign in as `admin@local.test`.
5. Change the password when prompted.

## Starting and stopping

Start:

```powershell
.\scripts\start-production.ps1
```

The start script reads `PORT` and `HOSTNAME` from `.env`. The default bind address is loopback. When the bind address is loopback, the startup message states that the application is not exposed on the local network.

Stop:

```powershell
.\scripts\stop-production.ps1
```

## Demonstration data

`npm run db:seed-demo` loads synthetic demonstration records. Use it only on an isolated demonstration or test database. Demonstration credentials are independent of the production bootstrap password. The demonstration seed does not print those passwords.

## Troubleshooting

| Problem | Action |
|---|---|
| `node` is not recognised | Install Node.js and reopen PowerShell |
| Script execution is blocked | Use process-scoped `Bypass` as shown above |
| Port already in use | Stop the other process or change `PORT` in `.env` |
| Login fails after first seed | Use the password printed during seed, then complete the mandatory password change |
| Database appears empty of projects | This is expected after a production seed |
| Need demonstration records | Use an isolated test database and `npm run db:seed-demo` |

## Notes

- Source installation requires Node.js on the evaluation computer.
- Default binding is loopback.
- Residual Italian labels may still appear in parts of the interface.
- This document does not certify production readiness.
