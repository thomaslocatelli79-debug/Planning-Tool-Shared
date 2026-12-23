# Planning Tool

Planning Tool is a local planning application for coordinating installation work between an internal planning team and one or more installation contractors.

The home screen is the Planning Matrix. Day-to-day work is recorded on the project Operational Sheet: preplanning, readiness, health and safety, logistics, customer communication, contractor response, planner confirmation and Green Light. The application also covers installed-product quantities, Return Visits, KPI reporting, audit history, notifications, backup and restore.

This repository contains the Planning Tool source. It is designed for local or authorised LAN use. Do not expose it directly to the Internet without an approved HTTPS reverse proxy, firewall and additional hardening.

## Main capabilities

- Authentication, user administration and role-based permissions
- Supplier isolation
- Project management and Technical Data
- Product catalogue
- Crew management and resource availability
- Planning Matrix, calendars and drag and drop
- Planning calculations and capacity management
- Preplanning, Change Planning and Force Planning
- Readiness and Green Light
- Installation quantities and Return Visits
- KPI calculations and graphical reports
- Issues, proposals and counterproposals
- To-do filters
- Operational Sheets
- Customer communications and customisable Master Mail templates
- PDF generation and CSV exports
- Backup and restore

## Technology stack

| Component | Technology |
|---|---|
| Framework | Next.js 16 App Router |
| Language | TypeScript |
| UI | React 19, Tailwind CSS 4 |
| Database | SQLite in WAL mode, through Prisma 6 |
| Validation | Zod |
| Dates | date-fns |
| Unit tests | Vitest |
| Browser tests | Playwright |
| Desktop shell | Tauri 2 and Rust, optional |

## Repository structure

| Path | Purpose |
|---|---|
| `src/` | Next.js application, React components, Server Actions and domain logic |
| `prisma/` | Schema, migration history, production seed and demonstration seed |
| `scripts/` | Installation, start, stop, backup, restore and desktop helpers |
| `src-tauri/` | Optional Windows desktop shell |
| `tests/` | Unit and Playwright tests |
| `public/` | Static assets |
| `.env.example` | Safe configuration template |

## System requirements

| Requirement | Minimum | Verified for this repository |
|---|---|---|
| Operating system | Windows 10 or Windows 11 | Windows 10 / Windows 11 |
| Shell | Windows PowerShell 5.1 or later | Windows PowerShell 5.1 |
| Node.js | 20.0.0 or later | 24.16.0 |
| npm | Bundled with Node.js; use `package-lock.json` | 11.13.0 |
| Disk space | — | At least 10 GB free recommended before install |

Prisma is pinned to **6.19.3** in the lockfile. A free TCP port is required; the default is `3000`.

Full installation steps, manual procedures and troubleshooting are in [INSTALLATION.md](./INSTALLATION.md).

## Quick start

Open PowerShell in the repository root, the folder that contains `package.json`:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\install-windows.ps1
```

Optional custom port when creating a new `.env`:

```powershell
.\scripts\install-windows.ps1 -Port 8080
```

The process-scoped execution policy lasts only for that PowerShell session.

The installer creates `.env` from `.env.example` when needed, installs dependencies with `npm ci --include=dev`, generates the Prisma client, applies migrations, runs the production seed and creates a production build.

The production seed creates roles, settings, catalogues and one bootstrap administrator. It does not create suppliers, crews, projects or demonstration users.

Do not run `npm run db:seed-demo` against a production database.

## Configuration

Copy `.env.example` to `.env` only when installing manually. The installer does this automatically and replaces the `SESSION_SECRET` placeholder with a random value.

Default network binding is loopback (`HOSTNAME=127.0.0.1`). LAN access requires an explicit configuration change.

## Local execution

```powershell
.\scripts\start-production.ps1
```

Open `http://127.0.0.1:3000/login` (use the port set in `.env` if different).

Stop with:

```powershell
.\scripts\stop-production.ps1
```

## Development commands

```powershell
npm ci --include=dev
.\node_modules\.bin\prisma.cmd generate
npm run dev
```

## Testing commands

```powershell
npm test
npm run typecheck
npm run lint
npm run test:e2e
```

Playwright uses an isolated `data/e2e.db` database.

## Desktop application

`src-tauri/` contains the optional Windows desktop shell. The packaged executable name is `planning-tool.exe`. The installer artefact name is `PlanningTool-Setup.exe`. The default desktop data directory is `PlanningTool`.

A packaged installer is not included in this source repository.

## Documentation

| Document | Purpose |
|---|---|
| [INSTALLATION.md](./INSTALLATION.md) | Clean Windows installation from source |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Application structure |
| [DEVELOPMENT.md](./DEVELOPMENT.md) | Development environment and tests |
| [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md) | Third-party components and notices |