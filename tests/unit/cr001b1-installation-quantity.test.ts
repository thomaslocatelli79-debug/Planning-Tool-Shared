import { execSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { SessionUser } from "@/lib/auth/session";
import { sessionAls } from "./p1-session-store";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: () => undefined }));
vi.mock("@/lib/request", () => ({ getRequestIp: async () => null }));
vi.mock("@/lib/auth/session", async () => {
  const { sessionAls: store } = await import("./p1-session-store");
  return { readSession: async () => store.getStore() ?? null };
});

const previousDatabaseUrl = process.env.DATABASE_URL;
const dir = mkdtempSync(path.join(tmpdir(), "cr001b1-"));
process.env.DATABASE_URL = `file:${path.join(dir, "qty.db").replace(/\\/g, "/")}`;

const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

let prisma: import("@prisma/client").PrismaClient;
let recordInstallationQuantities: typeof import("@/lib/services/installation-quantity").recordInstallationQuantities;
let correctInstallationQuantity: typeof import("@/lib/services/installation-quantity").correctInstallationQuantity;
let reverseInstallationQuantity: typeof import("@/lib/services/installation-quantity").reverseInstallationQuantity;
let activeInstalledQuantity: typeof import("@/lib/services/installation-quantity").activeInstalledQuantity;
let planningEstimate: typeof import("@/lib/services/suggestions").planningEstimate;

let adminId = "";
let alphaId = "";
let betaId = "";
let gammaId = "";
let mainId = "";
let visitId = "";
let secondId = "";
let thirdId = "";
let archiveId = "";
let workflowId = "";

function actor(id: string, role: string, fullName = role) {
  return { id, fullName, role };
}

function sessionUser(id: string, fullName: string, role: string): SessionUser {
  return {
    id,
    email: `${id}@local.test`,
    username: id,
    fullName,
    role,
    supplierId: null,
    supplierName: null,
    mustChangePassword: false,
    sessionId: `session-${id}`,
  };
}

async function projectWithLine(code: string, supplierId: string) {
  const project = await prisma.project.create({
    data: {
      code,
      title: code,
      customerName: "Customer",
      siteAddress: "Via Roma 1",
      city: "Milano",
      province: "MI",
      region: "Lombardia",
      macroArea: "NORD",
      supplierId,
      durationDays: 4,
      technicians: 2,
      version: 3,
      createdById: adminId,
    },
  });
  const technical = await prisma.projectTechnicalData.create({
    data: { projectId: project.id, technicalNotes: "Keep", createdById: adminId },
  });
  await prisma.projectProductLine.create({
    data: {
      technicalDataId: technical.id,
      category: "SECTIONAL_DOOR",
      description: "Planned sectional",
      quantity: 4,
      estimatedDays: 2,
    },
  });
  await prisma.projectProductLine.create({
    data: {
      technicalDataId: technical.id,
      category: "LEGACY_SHUTTER",
      description: "Historical shutter",
      quantity: 2,
      estimatedDays: 1,
    },
  });
  return project;
}

describe("CR-001B.1 installed quantities", () => {
  beforeAll(async () => {
    execSync("npx prisma migrate deploy", {
      cwd: process.cwd(),
      env: process.env,
      stdio: "pipe",
    });
    ({ prisma } = await import("@/lib/db"));
    ({
      recordInstallationQuantities,
      correctInstallationQuantity,
      reverseInstallationQuantity,
      activeInstalledQuantity,
    } = await import("@/lib/services/installation-quantity"));
    ({ planningEstimate } = await import("@/lib/services/suggestions"));

    await prisma.role.createMany({
      data: [
        { code: "ADMIN", label: "Administrator", description: "Administrator" },
        { code: "PLANNER", label: "Planner", description: "Planner" },
        { code: "INSTALLATORE", label: "Installer", description: "Installer" },
        { code: "VIEWER", label: "Viewer", description: "Viewer" },
      ],
    });
    const admin = await prisma.user.create({
      data: {
        email: "admin-b1@local.test",
        username: "admin-b1",
        fullName: "Administrator",
        passwordHash: "not-a-login",
        role: "ADMIN",
      },
    });
    await prisma.user.create({
      data: {
        email: "installer-b1@local.test",
        username: "installer-b1",
        fullName: "Installer",
        passwordHash: "not-a-login",
        role: "INSTALLATORE",
      },
    });
    await prisma.user.create({
      data: {
        email: "viewer-b1@local.test",
        username: "viewer-b1",
        fullName: "Viewer",
        passwordHash: "not-a-login",
        role: "VIEWER",
      },
    });
    adminId = admin.id;
    const alpha = await prisma.supplier.create({ data: { code: "ALPHA", name: "Alpha Install" } });
    const beta = await prisma.supplier.create({ data: { code: "BETA", name: "Beta Install" } });
    const gamma = await prisma.supplier.create({ data: { code: "GAMMA", name: "Gamma Other" } });
    alphaId = alpha.id;
    betaId = beta.id;
    gammaId = gamma.id;
    await prisma.configOption.create({
      data: { category: "PRODUCT_TYPE", code: "SECTIONAL_DOOR", label: "Sectional door", isActive: true },
    });
    await prisma.configOption.create({
      data: { category: "PRODUCT_TYPE", code: "DORMANT", label: "Dormant product", isActive: false },
    });

    const main = await projectWithLine("B1-MAIN", alphaId);
    mainId = main.id;
    const visit = await prisma.returnVisit.create({
      data: {
        projectId: mainId,
        supplierId: betaId,
        reason: "Finish the side door",
        status: "PIANIFICATO",
        plannedEnd: nextMonth,
      },
    });
    visitId = visit.id;
    secondId = (await projectWithLine("B1-SECOND", alphaId)).id;
    thirdId = (await projectWithLine("B1-THIRD", alphaId)).id;
    archiveId = (await projectWithLine("B1-ARCHIVE", alphaId)).id;
    workflowId = (await projectWithLine("B1-FLOW", alphaId)).id;
  }, 120_000);

  afterAll(async () => {
    await prisma.$disconnect();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    await rm(dir, { recursive: true, force: true });
  });

  it("stores a positive quantity and an explicit zero, and does not invent a missing quantity", async () => {
    const recorded = await recordInstallationQuantities(
      {
        projectId: mainId,
        source: "COMPLETION",
        submissionKey: "main-completion",
        occurredAt: yesterday,
        confirmedPerformed: true,
        lines: [{ productCode: "sectional door", quantity: 8, supplierId: alphaId }],
      },
      actor(adminId, "ADMIN", "Administrator"),
    );
    expect(recorded.ids).toHaveLength(1);
    const row = await prisma.installationQuantity.findUniqueOrThrow({ where: { id: recorded.ids[0] } });
    expect(row.quantity).toBe(8);
    expect(row.productCode).toBe("SECTIONAL_DOOR");
    expect(row.productLabel).toBe("Sectional door");
    expect(row.supplierId).toBe(alphaId);
    const planned = await prisma.projectProductLine.findFirstOrThrow({
      where: { category: "SECTIONAL_DOOR", technicalData: { projectId: mainId } },
    });
    expect(planned.quantity).toBe(4);
    const empty = await recordInstallationQuantities(
      {
        projectId: secondId,
        source: "COMPLETION",
        submissionKey: "empty",
        occurredAt: yesterday,
        confirmedPerformed: true,
        lines: [],
      },
      actor(adminId, "ADMIN", "Administrator"),
    );
    expect(empty.ids).toEqual([]);
    expect(await prisma.installationQuantity.count({ where: { projectId: secondId } })).toBe(0);
  });

  it("rejects a negative quantity, an unknown code, an inactive unused code and a future date", async () => {
    const base = {
      projectId: secondId,
      source: "COMPLETION" as const,
      occurredAt: yesterday,
      confirmedPerformed: true,
      submissionKey: "rejected",
    };
    await expect(
      recordInstallationQuantities(
        { ...base, lines: [{ productCode: "SECTIONAL_DOOR", quantity: -1, supplierId: alphaId }] },
        actor(adminId, "ADMIN", "Administrator"),
      ),
    ).rejects.toThrow(/whole number/);
    await expect(
      recordInstallationQuantities(
        { ...base, submissionKey: "unknown", lines: [{ productCode: "NOT_A_PRODUCT", quantity: 1, supplierId: alphaId }] },
        actor(adminId, "ADMIN", "Administrator"),
      ),
    ).rejects.toThrow(/not available/);
    await expect(
      recordInstallationQuantities(
        { ...base, submissionKey: "dormant", lines: [{ productCode: "DORMANT", quantity: 1, supplierId: alphaId }] },
        actor(adminId, "ADMIN", "Administrator"),
      ),
    ).rejects.toThrow(/not available/);
    await expect(
      recordInstallationQuantities(
        {
          ...base,
          submissionKey: "future",
          occurredAt: nextMonth,
          lines: [{ productCode: "SECTIONAL_DOOR", quantity: 1, supplierId: alphaId }],
        },
        actor(adminId, "ADMIN", "Administrator"),
      ),
    ).rejects.toThrow(/future/);
    expect(await prisma.installationQuantity.count({ where: { projectId: secondId } })).toBe(0);
  });

  it("requires an explicit contractor when more than one company is on the project", async () => {
    await expect(
      recordInstallationQuantities(
        {
          projectId: mainId,
          source: "RETURN_VISIT",
          returnVisitId: visitId,
          submissionKey: "ambiguous",
          occurredAt: yesterday,
          confirmedPerformed: true,
          lines: [{ productCode: "SECTIONAL_DOOR", quantity: 1 }],
        },
        actor(adminId, "ADMIN", "Administrator"),
      ),
    ).rejects.toThrow(/Choose the installation contractor/);
    await expect(
      recordInstallationQuantities(
        {
          projectId: mainId,
          source: "RETURN_VISIT",
          returnVisitId: visitId,
          submissionKey: "outsider",
          occurredAt: yesterday,
          confirmedPerformed: true,
          lines: [{ productCode: "SECTIONAL_DOOR", quantity: 1, supplierId: gammaId }],
        },
        actor(adminId, "ADMIN", "Administrator"),
      ),
    ).rejects.toThrow(/not an installation contractor/);
  });

  it("records a return visit quantity without closing the visit or copying its future date", async () => {
    const recorded = await recordInstallationQuantities(
      {
        projectId: mainId,
        source: "RETURN_VISIT",
        returnVisitId: visitId,
        submissionKey: "visit-1",
        occurredAt: yesterday,
        confirmedPerformed: true,
        lines: [{ productCode: "LEGACY_SHUTTER", quantity: 0, supplierId: betaId }],
      },
      actor(adminId, "ADMIN", "Administrator"),
    );
    const row = await prisma.installationQuantity.findUniqueOrThrow({ where: { id: recorded.ids[0] } });
    expect(row.quantity).toBe(0);
    expect(row.occurredAt.getTime()).toBe(yesterday.getTime());
    expect(row.productLabel).toBe("Historical shutter");
    const visit = await prisma.returnVisit.findUniqueOrThrow({ where: { id: visitId } });
    expect(visit.status).toBe("PIANIFICATO");
    expect(visit.plannedEnd?.getTime()).toBe(nextMonth.getTime());
    const project = await prisma.project.findUniqueOrThrow({ where: { id: mainId } });
    expect(project.status).not.toBe("COMPLETATA");
    expect(project.version).toBe(3);
  });

  it("treats a repeated submission as the same registration", async () => {
    const again = await recordInstallationQuantities(
      {
        projectId: mainId,
        source: "COMPLETION",
        submissionKey: "main-completion",
        occurredAt: yesterday,
        confirmedPerformed: true,
        lines: [{ productCode: "SECTIONAL_DOOR", quantity: 8, supplierId: alphaId }],
      },
      actor(adminId, "ADMIN", "Administrator"),
    );
    expect(again.ids).toHaveLength(1);
    expect(await activeInstalledQuantity(mainId, "SECTIONAL_DOOR", alphaId)).toBe(8);
  });

  it("corrects 8 to 6 and then 6 to 0 without adding the quantities together", async () => {
    const first = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: mainId, source: "COMPLETION", deletedAt: null },
    });
    const corrected = await correctInstallationQuantity(
      { id: first.id, quantity: 6, submissionKey: "correct-6", note: "Recounted" },
      actor(adminId, "ADMIN", "Administrator"),
    );
    expect(await activeInstalledQuantity(mainId, "SECTIONAL_DOOR", alphaId)).toBe(6);
    const zero = await correctInstallationQuantity(
      { id: corrected.id, quantity: 0, submissionKey: "correct-0" },
      actor(adminId, "ADMIN", "Administrator"),
    );
    expect(await activeInstalledQuantity(mainId, "SECTIONAL_DOOR", alphaId)).toBe(0);
    const history = await prisma.installationQuantity.findMany({
      where: { projectId: mainId, source: "COMPLETION" },
      orderBy: { createdAt: "asc" },
    });
    expect(history.map((row) => row.quantity)).toEqual([8, 6, 0]);
    const [original, correctedRow, zeroRow] = history;
    expect(original?.deletedAt).not.toBeNull();
    expect(correctedRow?.deletedAt).not.toBeNull();
    expect(zeroRow?.id).toBe(zero.id);
    const audit = await prisma.auditLog.findFirst({
      where: { action: "INSTALLATION_QUANTITY_CORRECTED", entityId: corrected.id },
    });
    expect(audit?.userId).toBe(adminId);
    expect(JSON.stringify(audit?.details)).toContain("8");
  });

  it("reverses an active row and keeps it out of the total", async () => {
    const active = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: mainId, source: "COMPLETION", deletedAt: null },
    });
    await reverseInstallationQuantity({ id: active.id, note: "Entered on the wrong project" }, actor(adminId, "ADMIN", "Administrator"));
    expect(await activeInstalledQuantity(mainId, "SECTIONAL_DOOR", alphaId)).toBe(0);
    const kept = await prisma.installationQuantity.findUniqueOrThrow({ where: { id: active.id } });
    expect(kept.deletedAt).not.toBeNull();
    expect(kept.quantity).toBe(0);
    const audit = await prisma.auditLog.findFirst({
      where: { action: "INSTALLATION_QUANTITY_REVERSED", entityId: active.id },
    });
    expect(audit?.summary).toContain("0");
  });

  it("lets two identical submissions create one row", async () => {
    const input = {
      projectId: thirdId,
      source: "COMPLETION" as const,
      submissionKey: "same-key",
      occurredAt: yesterday,
      confirmedPerformed: true,
      lines: [{ productCode: "SECTIONAL_DOOR", quantity: 5, supplierId: alphaId }],
    };
    const results = await Promise.allSettled([
      recordInstallationQuantities(input, actor(adminId, "ADMIN", "Administrator")),
      recordInstallationQuantities(input, actor(adminId, "ADMIN", "Administrator")),
    ]);
    expect(results.some((result) => result.status === "fulfilled")).toBe(true);
    expect(await prisma.installationQuantity.count({ where: { projectId: thirdId, deletedAt: null } })).toBe(1);
    expect(await activeInstalledQuantity(thirdId, "SECTIONAL_DOOR")).toBe(5);
  });

  it("rejects a second completion batch even when the submission key differs", async () => {
    const results = await Promise.allSettled([
      recordInstallationQuantities(
        {
          projectId: secondId,
          source: "COMPLETION",
          submissionKey: "batch-a",
          occurredAt: yesterday,
          confirmedPerformed: true,
          lines: [{ productCode: "SECTIONAL_DOOR", quantity: 8, supplierId: alphaId }],
        },
        actor(adminId, "ADMIN", "Administrator"),
      ),
      recordInstallationQuantities(
        {
          projectId: secondId,
          source: "COMPLETION",
          submissionKey: "batch-b",
          occurredAt: yesterday,
          confirmedPerformed: true,
          lines: [{ productCode: "SECTIONAL_DOOR", quantity: 3, supplierId: alphaId }],
        },
        actor(adminId, "ADMIN", "Administrator"),
      ),
    ]);
    const fulfilled = results.filter((result) => result.status === "fulfilled");
    expect(fulfilled).toHaveLength(1);
    const total = await activeInstalledQuantity(secondId, "SECTIONAL_DOOR");
    expect(total === 8 || total === 3).toBe(true);
    expect(await prisma.installationQuantity.count({ where: { projectId: secondId } })).toBe(1);
  });

  it("allows only one of two concurrent corrections", async () => {
    const active = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: secondId, deletedAt: null },
    });
    const results = await Promise.allSettled([
      correctInstallationQuantity(
        { id: active.id, quantity: 6, submissionKey: "corr-a" },
        actor(adminId, "ADMIN", "Administrator"),
      ),
      correctInstallationQuantity(
        { id: active.id, quantity: 1, submissionKey: "corr-b" },
        actor(adminId, "ADMIN", "Administrator"),
      ),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    const total = await activeInstalledQuantity(secondId, "SECTIONAL_DOOR");
    expect(total === 6 || total === 1).toBe(true);
    const original = await prisma.installationQuantity.findUniqueOrThrow({ where: { id: active.id } });
    expect(original.deletedAt).not.toBeNull();
  });

  it("rolls back a failed registration and then accepts a valid retry", async () => {
    await expect(
      recordInstallationQuantities(
        {
          projectId: workflowId,
          source: "COMPLETION",
          submissionKey: "partial",
          occurredAt: yesterday,
          confirmedPerformed: true,
          lines: [
            { productCode: "SECTIONAL_DOOR", quantity: 2, supplierId: alphaId },
            { productCode: "NOT_A_PRODUCT", quantity: 2, supplierId: alphaId },
          ],
        },
        actor(adminId, "ADMIN", "Administrator"),
      ),
    ).rejects.toThrow(/not available/);
    expect(await prisma.installationQuantity.count({ where: { projectId: workflowId } })).toBe(0);
    await recordInstallationQuantities(
      {
        projectId: workflowId,
        source: "COMPLETION",
        submissionKey: "partial-retry",
        occurredAt: yesterday,
        confirmedPerformed: true,
        lines: [{ productCode: "SECTIONAL_DOOR", quantity: 2, supplierId: alphaId }],
      },
      actor(adminId, "ADMIN", "Administrator"),
    );
    expect(await activeInstalledQuantity(workflowId)).toBe(2);
    const project = await prisma.project.findUniqueOrThrow({ where: { id: workflowId } });
    expect(project.version).toBe(3);
    expect(project.durationDays).toBe(4);
  });

  it("keeps planning inputs and refuses installer and viewer writes", async () => {
    const estimate = planningEstimate({
      durationDays: 4,
      technicians: 2,
      technicalData: {
        productLines: [{ estimatedDays: 2 }, { estimatedDays: 1 }],
        agreedDurationDays: null,
        suggestedDurationDays: null,
        suggestedTechnicians: null,
      },
    } as never);
    expect(estimate).toEqual({ durationDays: 4, technicians: 2 });
    const installer = await prisma.user.findFirstOrThrow({ where: { role: "INSTALLATORE" } });
    await expect(
      recordInstallationQuantities(
        {
          projectId: archiveId,
          source: "COMPLETION",
          submissionKey: "installer",
          occurredAt: yesterday,
          confirmedPerformed: true,
          lines: [{ productCode: "SECTIONAL_DOOR", quantity: 1, supplierId: alphaId }],
        },
        actor(installer.id, "INSTALLATORE", "Installer"),
      ),
    ).rejects.toThrow(/Installer can only view/);
    const viewer = await prisma.user.findFirstOrThrow({ where: { role: "VIEWER" } });
    await expect(
      recordInstallationQuantities(
        {
          projectId: archiveId,
          source: "COMPLETION",
          submissionKey: "viewer",
          occurredAt: yesterday,
          confirmedPerformed: true,
          lines: [{ productCode: "SECTIONAL_DOOR", quantity: 1, supplierId: alphaId }],
        },
        actor(viewer.id, "VIEWER", "Viewer"),
      ),
    ).rejects.toThrow(/permission/i);
  });

  it("does not remove quantities when a return visit is cancelled", async () => {
    const { cancelReturnVisitAction } = await import("@/app/actions/matrix");
    const form = new FormData();
    form.set("returnVisitId", visitId);
    form.set("confirm", "1");
    const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      cancelReturnVisitAction(null, form),
    );
    expect(result.ok).toBe(true);
    const visit = await prisma.returnVisit.findUniqueOrThrow({ where: { id: visitId } });
    expect(visit.status).toBe("ANNULLATO");
    expect(visit.deletedAt).toBeNull();
    const kept = await prisma.installationQuantity.count({
      where: { returnVisitId: visitId, quantity: 0 },
    });
    expect(kept).toBe(1);
    await expect(
      recordInstallationQuantities(
        {
          projectId: mainId,
          source: "RETURN_VISIT",
          returnVisitId: visitId,
          submissionKey: "after-cancel",
          occurredAt: yesterday,
          confirmedPerformed: true,
          lines: [{ productCode: "SECTIONAL_DOOR", quantity: 1, supplierId: alphaId }],
        },
        actor(adminId, "ADMIN", "Administrator"),
      ),
    ).rejects.toThrow(/cancelled/);
  });

  it("leaves installation history in place when a project is archived", async () => {
    await recordInstallationQuantities(
      {
        projectId: archiveId,
        source: "COMPLETION",
        submissionKey: "archive-qty",
        occurredAt: yesterday,
        confirmedPerformed: true,
        lines: [{ productCode: "SECTIONAL_DOOR", quantity: 1, supplierId: alphaId }],
      },
      actor(adminId, "ADMIN", "Administrator"),
    );
    const { deleteProjectAction } = await import("@/app/actions/projects");
    const form = new FormData();
    form.set("projectId", archiveId);
    const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      deleteProjectAction(null, form),
    );
    expect(result.ok).toBe(true);
    const project = await prisma.project.findUniqueOrThrow({ where: { id: archiveId } });
    expect(project.status).toBe("ARCHIVIATA");
    expect(await prisma.installationQuantity.count({ where: { projectId: archiveId } })).toBe(1);
  });

  it("refuses supplier deletion when installation history exists and still completes a project without recording quantities", async () => {
    const { deleteSupplierAction } = await import("@/app/actions/suppliers");
    const form = new FormData();
    form.set("supplierId", alphaId);
    form.set("confirm", "CANCELLA");
    const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      deleteSupplierAction(null, form),
    );
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/installation quantities/);
    expect(await prisma.supplier.count({ where: { id: alphaId } })).toBe(1);

    const { completeActivityAction } = await import("@/app/actions/planning");
    const completion = new FormData();
    completion.set("projectId", workflowId);
    completion.set("actualEnd", yesterday.toISOString());
    completion.set("actualDays", "1");
    completion.set("actualTechnicians", "2");
    completion.set("finalOutcome", "COMPLETATA_REGOLARMENTE");
    const completed = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, completion),
    );
    expect(completed.ok).toBe(true);
    expect(await prisma.installationQuantity.count({ where: { projectId: workflowId } })).toBe(1);
    const project = await prisma.project.findUniqueOrThrow({ where: { id: workflowId } });
    expect(project.status).toBe("COMPLETATA");
  });
});

function migrationFiles(): string[] {
  const root = path.join(process.cwd(), "prisma", "migrations");
  return readdirSync(root)
    .filter((name) => name !== "migration_lock.toml")
    .sort()
    .filter((name) => name !== "20261218160000_installation_quantity")
    .map((name) => path.join(root, name, "migration.sql"));
}

describe("CR-001B.1 migration on disposable databases", () => {
  const folders: string[] = [];

  afterAll(async () => {
    await Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true })));
  });

  it("migrates a clean database and accepts a second deploy", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "cr001b1-clean-"));
    folders.push(folder);
    const file = path.join(folder, "clean.db");
    const url = `file:${file.replace(/\\/g, "/")}`;
    execSync("npx prisma migrate deploy", {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: url },
      stdio: "pipe",
    });
    execSync("npx prisma migrate deploy", {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: url },
      stdio: "pipe",
    });
    const db = new DatabaseSync(file);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'InstallationQuantity'").all();
    expect(tables).toHaveLength(1);
    const rows = db.prepare('SELECT COUNT(*) AS n FROM "InstallationQuantity"').get() as { n: number };
    expect(rows.n).toBe(0);
    const applied = db.prepare(
      "SELECT COUNT(*) AS n FROM _prisma_migrations WHERE migration_name = '20261218160000_installation_quantity'",
    ).get() as { n: number };
    expect(applied.n).toBe(1);
    db.close();
  }, 60_000);

  it("preserves populated data and can be restored from a backup after a failed change", async () => {
    const folder = mkdtempSync(path.join(tmpdir(), "cr001b1-pop-"));
    folders.push(folder);
    const file = path.join(folder, "populated.db");
    const db = new DatabaseSync(file);
    db.exec("PRAGMA foreign_keys = OFF;");
    for (const migration of migrationFiles()) db.exec(readFileSync(migration, "utf8"));
    db.close();

    const url = `file:${file.replace(/\\/g, "/")}`;
    const client = new PrismaClient({ datasources: { db: { url } } });
    const supplier = await client.supplier.create({ data: { code: "KEEP", name: "Keep Supplier" } });
    const project = await client.project.create({
      data: {
        code: "KEEP-001",
        title: "Keep",
        customerName: "Customer",
        siteAddress: "Via Roma 1",
        city: "Milano",
        province: "MI",
        region: "Lombardia",
        macroArea: "NORD",
        supplierId: supplier.id,
      },
    });
    const technical = await client.projectTechnicalData.create({
      data: { projectId: project.id, technicalNotes: "Preserve me" },
    });
    await client.projectProductLine.create({
      data: { technicalDataId: technical.id, category: "LEGACY_SHUTTER", quantity: 4, estimatedDays: 2 },
    });
    await client.returnVisit.create({
      data: { projectId: project.id, supplierId: supplier.id, reason: "Keep the visit" },
    });
    await client.$disconnect();

    const backup = path.join(folder, "backup.db");
    copyFileSync(file, backup);

    const damaged = new DatabaseSync(file);
    damaged.exec('DELETE FROM "Project";');
    damaged.close();
    copyFileSync(backup, file);

    const restored = new DatabaseSync(file);
    const projectRow = restored.prepare('SELECT code FROM "Project"').get() as { code: string };
    expect(projectRow.code).toBe("KEEP-001");
    const missing = restored.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'InstallationQuantity'",
    ).all();
    expect(missing).toHaveLength(0);
    restored.exec(readFileSync(
      path.join(process.cwd(), "prisma", "migrations", "20261218160000_installation_quantity", "migration.sql"),
      "utf8",
    ));
    const technicalRow = restored.prepare('SELECT technicalNotes FROM "ProjectTechnicalData"').get() as { technicalNotes: string };
    const line = restored.prepare('SELECT quantity, estimatedDays FROM "ProjectProductLine"').get() as { quantity: number; estimatedDays: number };
    const visit = restored.prepare('SELECT reason FROM "ReturnVisit"').get() as { reason: string };
    const supplierRow = restored.prepare('SELECT code FROM "Supplier"').get() as { code: string };
    const installed = restored.prepare('SELECT COUNT(*) AS n FROM "InstallationQuantity"').get() as { n: number };
    expect(technicalRow.technicalNotes).toBe("Preserve me");
    expect(line).toEqual({ quantity: 4, estimatedDays: 2 });
    expect(visit.reason).toBe("Keep the visit");
    expect(supplierRow.code).toBe("KEEP");
    expect(installed.n).toBe(0);
    const fk = restored.prepare("PRAGMA foreign_key_check").all();
    expect(fk).toEqual([]);
    restored.close();
  });
});
