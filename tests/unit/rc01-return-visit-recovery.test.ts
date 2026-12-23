import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
const dir = mkdtempSync(path.join(tmpdir(), "rc01-recovery-"));
process.env.DATABASE_URL = `file:${path.join(dir, "qty.db").replace(/\\/g, "/")}`;

const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
const today = new Date();

let prisma: import("@prisma/client").PrismaClient;
let completeActivityAction: typeof import("@/app/actions/planning").completeActivityAction;
let createReturnVisitAction: typeof import("@/app/actions/matrix").createReturnVisitAction;
let cancelReturnVisitAction: typeof import("@/app/actions/matrix").cancelReturnVisitAction;
let recordReturnVisitQuantitiesAction: typeof import("@/app/actions/installation-quantity").recordReturnVisitQuantitiesAction;
let syncProjectCompletion: typeof import("@/lib/services/project-completion").syncProjectCompletion;
let activeInstalledQuantity: typeof import("@/lib/services/installation-quantity").activeInstalledQuantity;
let loadInstallationKpi: typeof import("@/lib/services/installation-kpi").loadInstallationKpi;

let adminId = "";
let alphaId = "";
let betaId = "";
let alphaTeamId = "";
let betaTeamId = "";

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

function completionForm(projectId: string, extra: Record<string, string> = {}) {
  const form = new FormData();
  form.set("projectId", projectId);
  form.set("actualEnd", yesterday.toISOString().slice(0, 10));
  form.set("actualDays", "1");
  form.set("actualTechnicians", "2");
  form.set("finalOutcome", extra.finalOutcome ?? "PARZIALE");
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  return form;
}

async function projectWithPlan(code: string, quantity = 20) {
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
      supplierId: alphaId,
      assignedTeamId: alphaTeamId,
      durationDays: 1,
      technicians: 2,
      version: 3,
      status: "CONFERMATA",
      planningStatus: "CONFERMATA",
      createdById: adminId,
    },
  });
  const technical = await prisma.projectTechnicalData.create({
    data: { projectId: project.id, createdById: adminId },
  });
  await prisma.projectProductLine.create({
    data: {
      technicalDataId: technical.id,
      category: "SECTIONAL_DOOR",
      description: "Sectional door",
      quantity,
    },
  });
  await prisma.planningAssignment.create({
    data: {
      projectId: project.id,
      teamId: alphaTeamId,
      startDate: yesterday,
      endDate: yesterday,
      durationDays: 1,
      technicians: 2,
      status: "ATTIVA",
    },
  });
  return project;
}

async function completeProject(
  projectId: string,
  quantity: string | null,
  key: string,
  outcome = "PARZIALE",
) {
  const form = completionForm(projectId, { finalOutcome: outcome });
  if (quantity != null) {
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", quantity);
    form.append("installedSupplierId", alphaId);
    form.set("submissionKey", key);
    form.set("installedConfirmed", "1");
    if (quantity !== "20") form.set("quantityDiscrepancyConfirmed", "1");
  }
  return sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
    completeActivityAction(null, form),
  );
}

async function scheduleReturn(projectId: string, teamId: string, start: Date, reason: string) {
  const form = new FormData();
  form.set("projectId", projectId);
  form.set("type", "RITORNO");
  form.set("reason", reason);
  form.set("durationDays", "1");
  form.set("technicians", "2");
  form.set("teamId", teamId);
  form.set("plannedStart", start.toISOString().slice(0, 10));
  const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
    createReturnVisitAction(null, form),
  );
  expect(result.ok).toBe(true);
  return prisma.returnVisit.findFirstOrThrow({
    where: { projectId, reason, deletedAt: null },
    orderBy: { createdAt: "desc" },
  });
}

async function cancelReturn(returnVisitId: string) {
  const form = new FormData();
  form.set("returnVisitId", returnVisitId);
  form.set("confirm", "1");
  return sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
    cancelReturnVisitAction(null, form),
  );
}

describe("RC-01 return visit cancellation recovery", () => {
  beforeAll(async () => {
    execSync("npx prisma migrate deploy", {
      cwd: process.cwd(),
      env: process.env,
      stdio: "pipe",
    });
    ({ prisma } = await import("@/lib/db"));
    ({ completeActivityAction } = await import("@/app/actions/planning"));
    ({ createReturnVisitAction, cancelReturnVisitAction } = await import("@/app/actions/matrix"));
    ({ recordReturnVisitQuantitiesAction } = await import("@/app/actions/installation-quantity"));
    ({ syncProjectCompletion } = await import("@/lib/services/project-completion"));
    ({ activeInstalledQuantity } = await import("@/lib/services/installation-quantity"));
    ({ loadInstallationKpi } = await import("@/lib/services/installation-kpi"));

    await prisma.role.createMany({
      data: [{ code: "ADMIN", label: "Administrator", description: "Administrator" }],
    });
    const admin = await prisma.user.create({
      data: {
        email: "admin-rc01@local.test",
        username: "admin-rc01",
        fullName: "Administrator",
        role: "ADMIN",
        passwordHash: "x",
      },
    });
    adminId = admin.id;
    const alpha = await prisma.supplier.create({
      data: { code: "RC-ALPHA", name: "Alpha Installations Long Name Ltd" },
    });
    const beta = await prisma.supplier.create({
      data: { code: "RC-BETA", name: "Beta Service" },
    });
    alphaId = alpha.id;
    betaId = beta.id;
    const alphaTeam = await prisma.team.create({
      data: {
        code: "RC-A1",
        name: "Alpha crew",
        supplierId: alpha.id,
        leadName: "Lead",
        baseCity: "Milano",
        province: "MI",
        region: "Lombardia",
        macroArea: "NORD",
        color: "#333333",
        defaultTechnicians: 2,
      },
    });
    const betaTeam = await prisma.team.create({
      data: {
        code: "RC-B1",
        name: "Beta crew",
        supplierId: beta.id,
        leadName: "Lead",
        baseCity: "Milano",
        province: "MI",
        region: "Lombardia",
        macroArea: "NORD",
        color: "#333333",
        defaultTechnicians: 2,
      },
    });
    alphaTeamId = alphaTeam.id;
    betaTeamId = betaTeam.id;
    await prisma.configOption.create({
      data: { category: "PRODUCT_TYPE", code: "SECTIONAL_DOOR", label: "Sectional door", isActive: true },
    });
  }, 120_000);

  afterAll(async () => {
    await prisma.$disconnect();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    await rm(dir, { recursive: true, force: true });
  });

  it("restores a completed project after the only return visit is cancelled", async () => {
    const project = await projectWithPlan("RC-ONE");
    expect((await completeProject(project.id, "10", "rc-one")).ok).toBe(true);
    const visit = await scheduleReturn(project.id, alphaTeamId, tomorrow, "Only visit");
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      "CONFERMATA",
    );
    expect((await cancelReturn(visit.id)).ok).toBe(true);
    const after = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(after.status).toBe("COMPLETATA");
    expect(after.planningStatus).toBe("COMPLETATA");
    expect(after.finalOutcome).toBe("PARZIALE");
    expect(after.actualEnd).not.toBeNull();
  });

  it("keeps the project open while another return visit remains, then restores after the last cancellation", async () => {
    const project = await projectWithPlan("RC-TWO");
    expect((await completeProject(project.id, "10", "rc-two")).ok).toBe(true);
    const first = await scheduleReturn(project.id, alphaTeamId, tomorrow, "First visit");
    const secondStart = new Date(tomorrow.getTime() + 2 * 24 * 60 * 60 * 1000);
    const second = await scheduleReturn(project.id, betaTeamId, secondStart, "Second visit");
    expect((await cancelReturn(first.id)).ok).toBe(true);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      "CONFERMATA",
    );
    expect((await cancelReturn(second.id)).ok).toBe(true);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      "COMPLETATA",
    );
  });

  it("preserves recorded return quantities and KPI totals when the visit is cancelled", async () => {
    const project = await projectWithPlan("RC-QTY");
    expect((await completeProject(project.id, "15", "rc-qty")).ok).toBe(true);
    const visit = await scheduleReturn(project.id, betaTeamId, yesterday, "Record then cancel");
    const form = new FormData();
    form.set("projectId", project.id);
    form.set("returnVisitId", visit.id);
    form.set(
      "expectedVersion",
      String((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).version),
    );
    form.set("submissionKey", "rc-qty-return");
    form.set("installedConfirmed", "1");
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "5");
    form.append("installedSupplierId", betaId);
    expect(
      (
        await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
          recordReturnVisitQuantitiesAction(null, form),
        )
      ).ok,
    ).toBe(true);
    const beforeCancel = await activeInstalledQuantity(project.id, "SECTIONAL_DOOR");
    expect(beforeCancel).toBe(20);
    expect((await cancelReturn(visit.id)).ok).toBe(true);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR", alphaId)).toBe(15);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR", betaId)).toBe(5);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR")).toBe(20);
    const kpi = await loadInstallationKpi({
      from: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      to: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    expect(kpi.result.totalInstalledUnits).toBeGreaterThanOrEqual(20);
    const after = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(after.status).toBe("COMPLETATA");
    expect(after.supplierId).toBe(alphaId);
  });

  it("does not restore a project that still has an active installation assignment", async () => {
    const project = await projectWithPlan("RC-ASSIGN");
    expect((await completeProject(project.id, "10", "rc-assign")).ok).toBe(true);
    const visit = await scheduleReturn(project.id, alphaTeamId, tomorrow, "Assignment remains");
    await prisma.planningAssignment.create({
      data: {
        projectId: project.id,
        teamId: alphaTeamId,
        startDate: tomorrow,
        endDate: tomorrow,
        durationDays: 1,
        technicians: 2,
        status: "ATTIVA",
      },
    });
    expect((await cancelReturn(visit.id)).ok).toBe(true);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      "CONFERMATA",
    );
  });

  it("does not complete a project that was never previously completed", async () => {
    const project = await projectWithPlan("RC-OPEN");
    await prisma.planningAssignment.updateMany({
      where: { projectId: project.id },
      data: { startDate: tomorrow, endDate: tomorrow },
    });
    const visit = await scheduleReturn(project.id, alphaTeamId, tomorrow, "Never completed");
    expect((await cancelReturn(visit.id)).ok).toBe(true);
    const after = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(after.status).toBe("CONFERMATA");
    expect(after.finalOutcome).toBeNull();
  });

  it("does not restore after a subsequent manual status change", async () => {
    const project = await projectWithPlan("RC-MANUAL");
    expect((await completeProject(project.id, "10", "rc-manual")).ok).toBe(true);
    const visit = await scheduleReturn(project.id, alphaTeamId, tomorrow, "Manual change");
    await prisma.auditLog.create({
      data: {
        userId: adminId,
        userLabel: "Administrator",
        action: "CAMBIO_STATO_COMMESSA",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: "Manual status change",
        status: "OK",
      },
    });
    expect((await cancelReturn(visit.id)).ok).toBe(true);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      "CONFERMATA",
    );
  });

  it("does not change an archived project", async () => {
    const project = await projectWithPlan("RC-ARCH");
    expect((await completeProject(project.id, "10", "rc-arch")).ok).toBe(true);
    const visit = await scheduleReturn(project.id, alphaTeamId, tomorrow, "Archive later");
    await prisma.project.update({
      where: { id: project.id },
      data: { status: "ARCHIVIATA", planningStatus: "COMPLETATA" },
    });
    await prisma.returnVisit.update({
      where: { id: visit.id },
      data: { status: "ANNULLATO" },
    });
    await syncProjectCompletion(project.id);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      "ARCHIVIATA",
    );
  });

  it("rejects a duplicate cancellation and leaves the restored status unchanged", async () => {
    const project = await projectWithPlan("RC-DUP");
    expect((await completeProject(project.id, null, "rc-dup")).ok).toBe(true);
    const visit = await scheduleReturn(project.id, alphaTeamId, tomorrow, "Duplicate cancel");
    expect((await cancelReturn(visit.id)).ok).toBe(true);
    const second = await cancelReturn(visit.id);
    expect(second.ok).toBe(false);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      "COMPLETATA",
    );
  });

  it("restores partial completion and a project completed without quantities", async () => {
    const partial = await projectWithPlan("RC-PART");
    expect((await completeProject(partial.id, "10", "rc-part", "PARZIALE")).ok).toBe(true);
    const partialVisit = await scheduleReturn(partial.id, alphaTeamId, tomorrow, "Partial");
    expect((await cancelReturn(partialVisit.id)).ok).toBe(true);
    const partialAfter = await prisma.project.findUniqueOrThrow({ where: { id: partial.id } });
    expect(partialAfter.status).toBe("COMPLETATA");
    expect(partialAfter.finalOutcome).toBe("PARZIALE");

    const blank = await projectWithPlan("RC-BLANK");
    expect((await completeProject(blank.id, null, "rc-blank", "COMPLETATA_REGOLARMENTE")).ok).toBe(
      true,
    );
    const blankVisit = await scheduleReturn(blank.id, alphaTeamId, tomorrow, "No quantities");
    expect((await cancelReturn(blankVisit.id)).ok).toBe(true);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: blank.id } })).status).toBe(
      "COMPLETATA",
    );
  });

  it("restores after cancelling a visit assigned to another contractor", async () => {
    const project = await projectWithPlan("RC-BETA");
    expect((await completeProject(project.id, "10", "rc-beta")).ok).toBe(true);
    const visit = await scheduleReturn(project.id, betaTeamId, tomorrow, "Other contractor");
    expect(visit.supplierId).toBe(betaId);
    expect((await cancelReturn(visit.id)).ok).toBe(true);
    const after = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(after.status).toBe("COMPLETATA");
    expect(after.supplierId).toBe(alphaId);
  });

  it("restores after cancelling future, current or elapsed return visits", async () => {
    for (const [code, start] of [
      ["RC-FUT", tomorrow],
      ["RC-TODAY", today],
      ["RC-PAST", yesterday],
    ] as const) {
      const project = await projectWithPlan(code);
      expect((await completeProject(project.id, "10", code)).ok).toBe(true);
      const visit = await scheduleReturn(project.id, alphaTeamId, start, code);
      expect((await cancelReturn(visit.id)).ok).toBe(true);
      expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
        "COMPLETATA",
      );
    }
  });

  it("keeps a consistent status when cancellation races with a new return visit", async () => {
    const project = await projectWithPlan("RC-RACE");
    expect((await completeProject(project.id, "10", "rc-race")).ok).toBe(true);
    const visit = await scheduleReturn(project.id, alphaTeamId, tomorrow, "Race cancel");
    const cancelForm = new FormData();
    cancelForm.set("returnVisitId", visit.id);
    cancelForm.set("confirm", "1");
    const createForm = new FormData();
    createForm.set("projectId", project.id);
    createForm.set("type", "RITORNO");
    createForm.set("reason", "Race create");
    createForm.set("durationDays", "1");
    createForm.set("technicians", "2");
    createForm.set("teamId", betaTeamId);
    createForm.set("plannedStart", tomorrow.toISOString().slice(0, 10));
    await Promise.all([
      sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
        cancelReturnVisitAction(null, cancelForm),
      ),
      sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
        createReturnVisitAction(null, createForm),
      ),
    ]);
    const after = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    const activeVisits = await prisma.returnVisit.count({
      where: {
        projectId: project.id,
        deletedAt: null,
        status: { in: ["DA_PIANIFICARE", "PIANIFICATO", "IN_CORSO"] },
      },
    });
    if (activeVisits > 0) {
      expect(after.status).toBe("CONFERMATA");
    } else {
      expect(after.status).toBe("COMPLETATA");
    }
    const audits = await prisma.auditLog.findMany({
      where: { entityLabel: project.code, action: "RITORNO_ANNULLATO" },
    });
    expect(audits.length).toBeGreaterThan(0);
  });

  it("records 15 plus 5 across two contractors without double counting", async () => {
    const project = await projectWithPlan("RC-KPI");
    expect((await completeProject(project.id, "15", "rc-kpi")).ok).toBe(true);
    const visit = await scheduleReturn(project.id, betaTeamId, yesterday, "Finish five");
    const form = new FormData();
    form.set("projectId", project.id);
    form.set("returnVisitId", visit.id);
    form.set(
      "expectedVersion",
      String((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).version),
    );
    form.set("submissionKey", "rc-kpi-return");
    form.set("installedConfirmed", "1");
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "5");
    form.append("installedSupplierId", betaId);
    expect(
      (
        await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
          recordReturnVisitQuantitiesAction(null, form),
        )
      ).ok,
    ).toBe(true);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR", alphaId)).toBe(15);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR", betaId)).toBe(5);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR")).toBe(20);
    const { buildInstallationOverview } = await import("@/lib/domain/installation-overview");
    const overview = buildInstallationOverview({
      planned: [{ code: "SECTIONAL_DOOR", label: "Sectional door", quantity: 20 }],
      records: [
        {
          productCode: "SECTIONAL_DOOR",
          productLabel: "Sectional door",
          quantity: 15,
          supplierName: "Alpha",
          deletedAt: null,
        },
        {
          productCode: "SECTIONAL_DOOR",
          productLabel: "Sectional door",
          quantity: 5,
          supplierName: "Beta",
          deletedAt: null,
        },
      ],
      completed: false,
    });
    expect(overview.rows[0]?.remaining).toBe(0);
    expect(overview.progressPercent).toBe(100);
  });
});
