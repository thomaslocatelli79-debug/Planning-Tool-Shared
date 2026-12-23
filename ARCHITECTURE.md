# Architecture

Planning Tool is a Next.js application with a SQLite database and an optional Tauri desktop shell.

## Frontend

The user interface is a React 19 application using the Next.js App Router. Pages live under `src/app`. Shared interface components live under `src/components`. The Planning Matrix is the main operational screen. Project work is recorded on the Operational Sheet.

## Backend

Server-side work runs in the same Next.js process. There is no separate application server. Production output uses Next.js standalone mode.

API routes under `src/app/api` provide health checks, PDF generation, exports and related endpoints.

## Server Actions

Mutating operations are implemented as Server Actions under `src/app/actions`. Actions authenticate the current user, check permissions and then call application services.

## Application services

Domain rules live under `src/lib/domain`. Persistence and orchestration live under `src/lib/services`. Representative services include planning, capacity, installation quantities, KPI calculation, customer mail, backup and project access.

## Database structure

Prisma defines the schema in `prisma/schema.prisma`. SQLite is used in WAL mode. The committed migration history in `prisma/migrations` is required for installation.

Important records include users, roles, suppliers, crews, projects, planning assignments, readiness, installation quantities, Return Visits, issues, proposals, notifications and audit events.

`InstallationQuantity` is the authoritative record of installed quantities. Cancelled or superseded rows are marked with `deletedAt`.

## Authentication and authorisation

Authentication uses server-side sessions signed with `SESSION_SECRET`. Passwords are hashed with scrypt. The production seed creates a bootstrap administrator who must change password at first sign-in.

Authorisation is enforced on the server through the permission matrix in `src/lib/domain/permissions.ts`. Supplier users are isolated to their own supplier records.

## Planning and scheduling

The Planning Matrix presents crew capacity over time. Planners assign work, move planning items and resolve conflicts. Capacity rules, availability and Force Planning are implemented in domain and service modules. Drag and drop is handled by the matrix interface.

## Product management

The product catalogue stores installable products. Projects record planned products and Technical Data. Installation completion records installed quantities against those products.

## Installation quantities

Installation completion writes quantity rows. Return Visits and quantity corrections preserve history rather than silently replacing earlier records. KPI attribution uses the recorded installation quantities.

## KPI calculations

KPI services aggregate operational outcomes, quantities and related project events. The KPI pages present calculated figures and graphical reports.

## Desktop architecture

`src-tauri` contains an optional Windows shell. The shell starts a local backend bound to loopback, stores packaged data under `%LOCALAPPDATA%\PlanningTool`, and opens the local application window. The health service identifier is `planning-tool`.

Legacy database discovery in the shared source looks only at an explicit `PLANNING_LEGACY_DB` path, an optional configured path, and the `PlanningTool` import folder. It does not search older product data directories.

## Backup and recovery

Backup and restore scripts copy the SQLite database and related sidecar files. Restore is intended for a controlled recovery of the same application database. Evaluation restores should use a disposable copy.
