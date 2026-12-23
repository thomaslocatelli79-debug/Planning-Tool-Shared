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
const dir = mkdtempSync(path.join(tmpdir(), "cr001-f01-"));
process.env.DATABASE_URL = `file:${path.join(dir, "qty.db").replace(/\\/g, "/")}`;

const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);

let prisma: import("@prisma/client").PrismaClient;
let completeActivityAction: typeof import("@/app/actions/planning").completeActivityAction;
let recordReturnVisitQuantitiesAction: typeof import("@/app/actions/installation-quantity").recordReturnVisitQuantitiesAction;
let recordOmittedInstallationQuantitiesAction: typeof import("@/app/actions/installation-quantity").recordOmittedInstallationQuantitiesAction;
let correctInstallationQuantityAction: typeof import("@/app/actions/installation-quantity").correctInstallationQuantityAction;
let reverseInstallationQuantityAction: typeof import("@/app/actions/installation-quantity").reverseInstallationQuantityAction;
let createReturnVisitAction: typeof import("@/app/actions/matrix").createReturnVisitAction;
let moveSecondaryPlanningEntity: typeof import("@/lib/services/planning-entity-move").moveSecondaryPlanningEntity;
let loadInstallationFormContext: typeof import("@/lib/services/installation-quantity").loadInstallationFormContext;
let activeInstalledQuantity: typeof import("@/lib/services/installation-quantity").activeInstalledQuantity;
let syncProjectCompletion: typeof import("@/lib/services/project-completion").syncProjectCompletion;
let canAccessProjectOrAssignedReturn: typeof import("@/lib/security/scope").canAccessProjectOrAssignedReturn;

let adminId = "";
let viewerId = "";
let installerAlphaId = "";
let installerBetaId = "";
let installerGammaId = "";
let alphaId = "";
let betaId = "";
let gammaId = "";
let alphaTeamId = "";
let betaTeamId = "";
let gammaTeamId = "";

function sessionUser(
  id: string,
  fullName: string,
  role: string,
  supplierId: string | null = null,
): SessionUser {
  return {
    id,
    email: `${id}@local.test`,
    username: id,
    fullName,
    role,
    supplierId,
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

async function completePartial(projectId: string, quantity: string, key: string) {
  const form = completionForm(projectId);
  form.append("installedProductCode", "SECTIONAL_DOOR");
  form.append("installedQuantity", quantity);
  form.append("installedSupplierId", alphaId);
  form.set("submissionKey", key);
  form.set("installedConfirmed", "1");
  if (quantity !== "20") form.set("quantityDiscrepancyConfirmed", "1");
  return sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
    completeActivityAction(null, form),
  );
}

describe("CR-001 Finding 01 quantity and return visit integrity", () => {
  beforeAll(async () => {
    execSync("npx prisma migrate deploy", {
      cwd: process.cwd(),
      env: process.env,
      stdio: "pipe",
    });
    ({ prisma } = await import("@/lib/db"));
    ({ completeActivityAction } = await import("@/app/actions/planning"));
    ({
      recordReturnVisitQuantitiesAction,
      recordOmittedInstallationQuantitiesAction,
      correctInstallationQuantityAction,
      reverseInstallationQuantityAction,
    } = await import("@/app/actions/installation-quantity"));
    ({ createReturnVisitAction } = await import("@/app/actions/matrix"));
    ({ moveSecondaryPlanningEntity } = await import("@/lib/services/planning-entity-move"));
    ({ loadInstallationFormContext, activeInstalledQuantity } = await import(
      "@/lib/services/installation-quantity"
    ));
    ({ syncProjectCompletion } = await import("@/lib/services/project-completion"));
    ({ canAccessProjectOrAssignedReturn } = await import("@/lib/security/scope"));

    await prisma.role.createMany({
      data: [
        { code: "ADMIN", label: "Administrator", description: "Administrator" },
        { code: "VIEWER", label: "Viewer", description: "Viewer" },
        { code: "INSTALLATORE_ADMIN", label: "Installer", description: "Installer" },
      ],
    });
    adminId = (
      await prisma.user.create({
        data: {
          email: "admin-f01@local.test",
          username: "admin-f01",
          fullName: "Administrator",
          passwordHash: "not-a-login",
          role: "ADMIN",
        },
      })
    ).id;
    viewerId = (
      await prisma.user.create({
        data: {
          email: "viewer-f01@local.test",
          username: "viewer-f01",
          fullName: "Viewer",
          passwordHash: "not-a-login",
          role: "VIEWER",
        },
      })
    ).id;
    alphaId = (await prisma.supplier.create({ data: { code: "ALFA-F01", name: "Alfa" } })).id;
    betaId = (await prisma.supplier.create({ data: { code: "BETA-F01", name: "Beta" } })).id;
    gammaId = (await prisma.supplier.create({ data: { code: "GAMMA-F01", name: "Gamma" } })).id;
    installerAlphaId = (
      await prisma.user.create({
        data: {
          email: "alfa-f01@local.test",
          username: "alfa-f01",
          fullName: "Alfa installer",
          passwordHash: "not-a-login",
          role: "INSTALLATORE_ADMIN",
          supplierId: alphaId,
        },
      })
    ).id;
    installerBetaId = (
      await prisma.user.create({
        data: {
          email: "beta-f01@local.test",
          username: "beta-f01",
          fullName: "Beta installer",
          passwordHash: "not-a-login",
          role: "INSTALLATORE_ADMIN",
          supplierId: betaId,
        },
      })
    ).id;
    installerGammaId = (
      await prisma.user.create({
        data: {
          email: "gamma-f01@local.test",
          username: "gamma-f01",
          fullName: "Gamma installer",
          passwordHash: "not-a-login",
          role: "INSTALLATORE_ADMIN",
          supplierId: gammaId,
        },
      })
    ).id;
    const team = async (code: string, supplierId: string) =>
      (
        await prisma.team.create({
          data: {
            supplierId,
            code,
            name: code,
            leadName: "Lead",
            baseCity: "Milano",
            province: "MI",
            region: "Lombardia",
            macroArea: "NORD",
            color: "#333333",
            defaultTechnicians: 2,
          },
        })
      ).id;
    alphaTeamId = await team("ALFA-1", alphaId);
    betaTeamId = await team("BETA-1", betaId);
    gammaTeamId = await team("GAMMA-1", gammaId);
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

  it("rejects a planned versus recorded mismatch until the discrepancy is confirmed", async () => {
    const project = await projectWithPlan("F01-MISMATCH");
    const form = completionForm(project.id);
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "10");
    form.append("installedSupplierId", alphaId);
    form.set("submissionKey", "mismatch-1");
    form.set("installedConfirmed", "1");
    const refused = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, form),
    );
    expect(refused.ok).toBe(false);
    expect(refused.message).toMatch(/differ from the planned quantities/i);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).not.toBe(
      "COMPLETATA",
    );

    form.set("quantityDiscrepancyConfirmed", "1");
    const saved = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, form),
    );
    expect(saved.ok).toBe(true);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).finalOutcome).toBe(
      "PARZIALE",
    );
  });

  it("corrects, cancels and re-registers a quantity on a completed project without reopening it", async () => {
    const project = await projectWithPlan("F01-REREG");
    expect((await completePartial(project.id, "10", "rereg-complete")).ok).toBe(true);
    const original = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: project.id, deletedAt: null },
    });

    const correction = new FormData();
    correction.set("id", original.id);
    correction.set("quantity", "20");
    correction.set("submissionKey", "rereg-correct");
    const corrected = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      correctInstallationQuantityAction(null, correction),
    );
    expect(corrected.ok).toBe(true);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR")).toBe(20);

    const unchanged = new FormData();
    const active = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: project.id, deletedAt: null },
    });
    unchanged.set("id", active.id);
    unchanged.set("quantity", "20");
    unchanged.set("submissionKey", "rereg-same");
    const noChange = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      correctInstallationQuantityAction(null, unchanged),
    );
    expect(noChange.ok).toBe(false);
    expect(noChange.message).toMatch(/No changes were made/);

    const reversal = new FormData();
    reversal.set("id", active.id);
    const cancelled = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      reverseInstallationQuantityAction(null, reversal),
    );
    expect(cancelled.ok).toBe(true);
    expect(cancelled.message).toMatch(/cancelled/i);
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id } })).toBe(2);
    expect(
      await prisma.installationQuantity.count({
        where: { projectId: project.id, deletedAt: null },
      }),
    ).toBe(0);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR")).toBe(0);

    const omitted = new FormData();
    omitted.set("projectId", project.id);
    omitted.set("submissionKey", "rereg-again");
    omitted.set("installedConfirmed", "1");
    omitted.append("installedProductCode", "SECTIONAL_DOOR");
    omitted.append("installedQuantity", "20");
    omitted.append("installedSupplierId", alphaId);
    const recorded = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      recordOmittedInstallationQuantitiesAction(null, omitted),
    );
    expect(recorded.ok).toBe(true);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR")).toBe(20);
    const after = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(after.status).toBe("COMPLETATA");
    expect(after.finalOutcome).toBe("PARZIALE");
    expect(await prisma.returnVisit.count({ where: { projectId: project.id } })).toBe(0);
  });

  it("records a previously omitted quantity on a completed project and rejects viewer writes", async () => {
    const project = await projectWithPlan("F01-OMIT");
    const empty = completionForm(project.id);
    expect(
      (
        await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
          completeActivityAction(null, empty),
        )
      ).ok,
    ).toBe(true);
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id } })).toBe(0);

    const form = new FormData();
    form.set("projectId", project.id);
    form.set("submissionKey", "omit-1");
    form.set("installedConfirmed", "1");
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "20");
    form.append("installedSupplierId", alphaId);
    const viewer = await sessionAls.run(sessionUser(viewerId, "Viewer", "VIEWER"), () =>
      recordOmittedInstallationQuantitiesAction(null, form),
    );
    expect(viewer.ok).toBe(false);

    const saved = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      recordOmittedInstallationQuantitiesAction(null, form),
    );
    expect(saved.ok).toBe(true);
    expect(await activeInstalledQuantity(project.id)).toBe(20);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      "COMPLETATA",
    );
  });

  it("prevents concurrent re-registration from creating two active completion quantities", async () => {
    const project = await projectWithPlan("F01-RACE");
    expect((await completePartial(project.id, "10", "race-complete")).ok).toBe(true);
    const active = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: project.id, deletedAt: null },
    });
    const reversal = new FormData();
    reversal.set("id", active.id);
    await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      reverseInstallationQuantityAction(null, reversal),
    );

    const first = new FormData();
    first.set("projectId", project.id);
    first.set("submissionKey", "race-a");
    first.set("installedConfirmed", "1");
    first.append("installedProductCode", "SECTIONAL_DOOR");
    first.append("installedQuantity", "20");
    first.append("installedSupplierId", alphaId);
    const second = new FormData();
    second.set("projectId", project.id);
    second.set("submissionKey", "race-b");
    second.set("installedConfirmed", "1");
    second.append("installedProductCode", "SECTIONAL_DOOR");
    second.append("installedQuantity", "20");
    second.append("installedSupplierId", alphaId);
    const results = await Promise.allSettled([
      sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
        recordOmittedInstallationQuantitiesAction(null, first),
      ),
      sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
        recordOmittedInstallationQuantitiesAction(null, second),
      ),
    ]);
    const okCount = results.filter(
      (result) => result.status === "fulfilled" && result.value.ok,
    ).length;
    expect(okCount).toBe(1);
    expect(
      await prisma.installationQuantity.count({
        where: { projectId: project.id, deletedAt: null },
      }),
    ).toBe(1);
  });

  it("proposes remaining quantities across two return visits and keeps contractor attribution", async () => {
    const project = await projectWithPlan("F01-SEQ");
    expect((await completePartial(project.id, "10", "seq-complete")).ok).toBe(true);
    const firstContext = await loadInstallationFormContext(project.id);
    expect(firstContext.products[0]?.previouslyInstalled).toBe(10);

    const firstVisit = await prisma.returnVisit.create({
      data: {
        projectId: project.id,
        supplierId: betaId,
        teamId: betaTeamId,
        reason: "Finish remaining doors",
        status: "PIANIFICATO",
        plannedStart: yesterday,
        plannedEnd: yesterday,
      },
    });
    const firstForm = new FormData();
    firstForm.set("projectId", project.id);
    firstForm.set("returnVisitId", firstVisit.id);
    firstForm.set("expectedVersion", String((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).version));
    firstForm.set("submissionKey", "seq-visit-1");
    firstForm.set("installedConfirmed", "1");
    firstForm.append("installedProductCode", "SECTIONAL_DOOR");
    firstForm.append("installedQuantity", "6");
    firstForm.append("installedSupplierId", betaId);
    expect(
      (
        await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
          recordReturnVisitQuantitiesAction(null, firstForm),
        )
      ).ok,
    ).toBe(true);

    const secondContext = await loadInstallationFormContext(project.id);
    expect(secondContext.products[0]?.previouslyInstalled).toBe(16);
    const secondVisit = await prisma.returnVisit.create({
      data: {
        projectId: project.id,
        supplierId: gammaId,
        teamId: gammaTeamId,
        reason: "Finish last doors",
        status: "PIANIFICATO",
        plannedStart: yesterday,
        plannedEnd: yesterday,
      },
    });
    const secondForm = new FormData();
    secondForm.set("projectId", project.id);
    secondForm.set("returnVisitId", secondVisit.id);
    secondForm.set(
      "expectedVersion",
      String((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).version),
    );
    secondForm.set("submissionKey", "seq-visit-2");
    secondForm.set("installedConfirmed", "1");
    secondForm.append("installedProductCode", "SECTIONAL_DOOR");
    secondForm.append("installedQuantity", "4");
    secondForm.append("installedSupplierId", gammaId);
    expect(
      (
        await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
          recordReturnVisitQuantitiesAction(null, secondForm),
        )
      ).ok,
    ).toBe(true);

    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR", alphaId)).toBe(10);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR", betaId)).toBe(6);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR", gammaId)).toBe(4);
    expect(await activeInstalledQuantity(project.id, "SECTIONAL_DOOR")).toBe(20);
    expect((await prisma.returnVisit.findUniqueOrThrow({ where: { id: firstVisit.id } })).status).toBe(
      "PIANIFICATO",
    );
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).supplierId).toBe(
      alphaId,
    );
  });

  it("stores the assigned crew supplier on a new return visit and notifies only that company", async () => {
    const project = await projectWithPlan("F01-SUP");
    expect((await completePartial(project.id, "10", "sup-complete")).ok).toBe(true);
    const form = new FormData();
    form.set("projectId", project.id);
    form.set("type", "RITORNO");
    form.set("reason", "Finish remaining doors");
    form.set("durationDays", "1");
    form.set("technicians", "2");
    form.set("teamId", betaTeamId);
    form.set("plannedStart", tomorrow.toISOString().slice(0, 10));
    const created = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      createReturnVisitAction(null, form),
    );
    expect(created.ok).toBe(true);
    const visit = await prisma.returnVisit.findFirstOrThrow({ where: { projectId: project.id } });
    expect(visit.supplierId).toBe(betaId);
    expect(visit.teamId).toBe(betaTeamId);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).supplierId).toBe(
      alphaId,
    );

    const notes = await prisma.notification.findMany({
      where: { projectId: project.id, type: "RITORNO_CREATO" },
    });
    expect(notes.some((note) => note.userId === installerBetaId)).toBe(true);
    expect(notes.some((note) => note.userId === installerAlphaId)).toBe(false);
    expect(notes.some((note) => note.userId === installerGammaId)).toBe(false);

    expect(
      await canAccessProjectOrAssignedReturn(
        { id: installerBetaId, role: "INSTALLATORE_ADMIN", supplierId: betaId },
        { id: project.id, supplierId: alphaId },
      ),
    ).toBe(true);
    expect(
      await canAccessProjectOrAssignedReturn(
        { id: installerGammaId, role: "INSTALLATORE_ADMIN", supplierId: gammaId },
        { id: project.id, supplierId: alphaId },
      ),
    ).toBe(false);

    await moveSecondaryPlanningEntity({
      user: {
        ...sessionUser(adminId, "Administrator", "ADMIN"),
        role: "ADMIN",
      },
      targetType: "RETURN",
      targetId: visit.id,
      teamId: gammaTeamId,
      startDate: tomorrow,
      endDate: tomorrow,
      durationDays: 1,
      technicians: 2,
      motivation: "Reassign to Gamma",
    });
    const moved = await prisma.returnVisit.findUniqueOrThrow({ where: { id: visit.id } });
    expect(moved.supplierId).toBe(gammaId);
    expect(moved.teamId).toBe(gammaTeamId);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).supplierId).toBe(
      alphaId,
    );
    const movedNotes = await prisma.notification.findMany({
      where: { projectId: project.id, userId: installerGammaId },
    });
    expect(movedNotes.length).toBeGreaterThan(0);
  });

  it("reopens a completed project for a future return visit and completes it after the visit has elapsed", async () => {
    const project = await projectWithPlan("F01-LIFE");
    expect((await completePartial(project.id, "10", "life-complete")).ok).toBe(true);
    const form = new FormData();
    form.set("projectId", project.id);
    form.set("type", "RITORNO");
    form.set("reason", "Future finish");
    form.set("durationDays", "1");
    form.set("technicians", "2");
    form.set("teamId", alphaTeamId);
    form.set("plannedStart", tomorrow.toISOString().slice(0, 10));
    expect(
      (
        await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
          createReturnVisitAction(null, form),
        )
      ).ok,
    ).toBe(true);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      "CONFERMATA",
    );

    const visit = await prisma.returnVisit.findFirstOrThrow({ where: { projectId: project.id } });
    const elapsed = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    await prisma.returnVisit.update({
      where: { id: visit.id },
      data: { plannedStart: elapsed, plannedEnd: elapsed },
    });
    await syncProjectCompletion(project.id);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      "COMPLETATA",
    );
  });

  it("records the cancelled-return recovery path on disposable data", async () => {
    const project = await projectWithPlan("F01-CANCEL");
    expect((await completePartial(project.id, "10", "cancel-complete")).ok).toBe(true);
    const form = new FormData();
    form.set("projectId", project.id);
    form.set("type", "RITORNO");
    form.set("reason", "Cancel later");
    form.set("durationDays", "1");
    form.set("technicians", "2");
    form.set("teamId", alphaTeamId);
    form.set("plannedStart", tomorrow.toISOString().slice(0, 10));
    expect(
      (
        await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
          createReturnVisitAction(null, form),
        )
      ).ok,
    ).toBe(true);
    const visit = await prisma.returnVisit.findFirstOrThrow({ where: { projectId: project.id } });
    await prisma.returnVisit.update({
      where: { id: visit.id },
      data: { status: "ANNULLATO" },
    });
    await syncProjectCompletion(project.id);
    const after = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    const activeAssignment = await prisma.planningAssignment.findFirst({
      where: { projectId: project.id, status: "ATTIVA", deletedAt: null },
    });
    expect(after.status).toBe("COMPLETATA");
    expect(after.planningStatus).toBe("COMPLETATA");
    expect(after.finalOutcome).toBe("PARZIALE");
    expect(activeAssignment).toBeNull();
  });
});
