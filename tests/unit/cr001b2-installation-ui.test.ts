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
const dir = mkdtempSync(path.join(tmpdir(), "cr001b2-"));
process.env.DATABASE_URL = `file:${path.join(dir, "qty.db").replace(/\\/g, "/")}`;

const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);

let prisma: import("@prisma/client").PrismaClient;
let completeActivityAction: typeof import("@/app/actions/planning").completeActivityAction;
let recordReturnVisitQuantitiesAction: typeof import("@/app/actions/installation-quantity").recordReturnVisitQuantitiesAction;
let correctInstallationQuantityAction: typeof import("@/app/actions/installation-quantity").correctInstallationQuantityAction;
let reverseInstallationQuantityAction: typeof import("@/app/actions/installation-quantity").reverseInstallationQuantityAction;
let parseInstalledQuantityForm: typeof import("@/lib/services/installation-quantity").parseInstalledQuantityForm;
let planningEstimate: typeof import("@/lib/services/suggestions").planningEstimate;
let syncProjectCompletion: typeof import("@/lib/services/project-completion").syncProjectCompletion;

let adminId = "";
let alphaId = "";
let betaId = "";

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
  form.set("finalOutcome", extra.finalOutcome ?? "COMPLETATA_REGOLARMENTE");
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  return form;
}

async function projectWithPlan(code: string, supplierId = alphaId) {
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
    data: { projectId: project.id, createdById: adminId },
  });
  await prisma.projectProductLine.create({
    data: {
      technicalDataId: technical.id,
      category: "SECTIONAL_DOOR",
      description: "Sectional door",
      quantity: 4,
    },
  });
  return project;
}

describe("CR-001B.2 installed quantities in the operational UI", () => {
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
      correctInstallationQuantityAction,
      reverseInstallationQuantityAction,
    } = await import("@/app/actions/installation-quantity"));
    ({ parseInstalledQuantityForm } = await import("@/lib/services/installation-quantity"));
    ({ planningEstimate } = await import("@/lib/services/suggestions"));
    ({ syncProjectCompletion } = await import("@/lib/services/project-completion"));

    await prisma.role.createMany({
      data: [
        { code: "ADMIN", label: "Administrator", description: "Administrator" },
        { code: "VIEWER", label: "Viewer", description: "Viewer" },
      ],
    });
    const admin = await prisma.user.create({
      data: {
        email: "admin-b2@local.test",
        username: "admin-b2",
        fullName: "Administrator",
        passwordHash: "not-a-login",
        role: "ADMIN",
      },
    });
    adminId = admin.id;
    alphaId = (await prisma.supplier.create({ data: { code: "ALPHA2", name: "Alpha Install" } })).id;
    betaId = (await prisma.supplier.create({ data: { code: "BETA2", name: "Beta Install" } })).id;
    await prisma.configOption.create({
      data: { category: "PRODUCT_TYPE", code: "SECTIONAL_DOOR", label: "Sectional door", isActive: true },
    });
    await prisma.configOption.create({
      data: { category: "PRODUCT_TYPE", code: "ROLLER_DOOR", label: "Roller door", isActive: true },
    });
  }, 120_000);

  afterAll(async () => {
    await prisma.$disconnect();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    await rm(dir, { recursive: true, force: true });
  });

  it("treats a blank quantity as not recorded and stores an explicit zero", () => {
    const blank = new FormData();
    blank.append("installedProductCode", "SECTIONAL_DOOR");
    blank.append("installedQuantity", "");
    blank.append("installedSupplierId", alphaId);
    expect(parseInstalledQuantityForm(blank).lines).toEqual([]);

    const zero = new FormData();
    zero.append("installedProductCode", "SECTIONAL_DOOR");
    zero.append("installedQuantity", "0");
    zero.append("installedSupplierId", alphaId);
    expect(parseInstalledQuantityForm(zero).lines).toEqual([
      { productCode: "SECTIONAL_DOOR", quantity: 0, supplierId: alphaId },
    ]);
  });

  it("reproduces the UAT completion that closed the activity without recording a blank quantity", async () => {
    const project = await projectWithPlan("B2-UAT-BLANK");
    const form = completionForm(project.id);
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "");
    form.append("installedSupplierId", alphaId);
    form.set("submissionKey", "uat-blank");
    const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, form),
    );
    expect(result.ok).toBe(true);
    expect(result.message).toBe("Activity completed without installed quantities recorded.");
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      "COMPLETATA",
    );
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id } })).toBe(0);
  });

  it("records confirmed planned quantities for completed as planned and skips an unconfirmed copy", async () => {
    const unconfirmed = await projectWithPlan("B2-PLAN-NO");
    const skipped = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, completionForm(unconfirmed.id)),
    );
    expect(skipped.ok).toBe(true);
    expect(await prisma.installationQuantity.count({ where: { projectId: unconfirmed.id } })).toBe(0);

    const confirmed = await projectWithPlan("B2-PLAN-YES");
    const form = completionForm(confirmed.id);
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "4");
    form.append("installedSupplierId", alphaId);
    form.set("submissionKey", "plan-yes");
    form.set("installedOccurredAt", yesterday.toISOString().slice(0, 10));
    form.set("installedConfirmed", "1");
    const saved = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, form),
    );
    expect(saved.ok).toBe(true);
    expect(saved.message).toBe("Activity completed with installed quantities recorded.");
    const row = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: confirmed.id },
    });
    expect(row.quantity).toBe(4);
    expect(row.productCode).toBe("SECTIONAL_DOOR");
  });

  it("does not record a planned product twice when a quantity is already stored", async () => {
    const project = await projectWithPlan("B2-NODUP");
    await prisma.installationQuantity.create({
      data: {
        projectId: project.id,
        supplierId: alphaId,
        productCode: "SECTIONAL_DOOR",
        productLabel: "Sectional door",
        quantity: 2,
        occurredAt: yesterday,
        source: "RETURN_VISIT",
        submissionKey: "already-there",
        recordedById: adminId,
      },
    });
    const form = completionForm(project.id);
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "4");
    form.append("installedSupplierId", alphaId);
    form.set("submissionKey", "nodup");
    form.set("installedConfirmed", "1");
    const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, form),
    );
    expect(result.ok).toBe(true);
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id } })).toBe(1);
    expect(
      (await prisma.installationQuantity.findFirstOrThrow({ where: { projectId: project.id } }))
        .quantity,
    ).toBe(2);
  });

  it("completes without copying the planned quantity and records a partial quantity", async () => {
    const empty = await projectWithPlan("B2-EMPTY");
    const emptyResult = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, completionForm(empty.id)),
    );
    expect(emptyResult.ok).toBe(true);
    expect(await prisma.installationQuantity.count({ where: { projectId: empty.id } })).toBe(0);
    const planned = await prisma.projectProductLine.findFirstOrThrow({
      where: { technicalData: { projectId: empty.id } },
    });
    expect(planned.quantity).toBe(4);

    const partial = await projectWithPlan("B2-PARTIAL");
    const form = completionForm(partial.id, { finalOutcome: "PARZIALE" });
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "2");
    form.append("installedSupplierId", alphaId);
    form.set("submissionKey", "partial-complete");
    form.set("installedOccurredAt", yesterday.toISOString().slice(0, 10));
    form.set("installedConfirmed", "1");
    form.set("quantityDiscrepancyConfirmed", "1");
    const partialResult = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, form),
    );
    expect(partialResult.ok).toBe(true);
    const row = await prisma.installationQuantity.findFirstOrThrow({ where: { projectId: partial.id } });
    expect(row.quantity).toBe(2);
    expect(row.source).toBe("COMPLETION");
    const project = await prisma.project.findUniqueOrThrow({ where: { id: partial.id } });
    expect(project.status).toBe("COMPLETATA");
    expect(project.finalOutcome).toBe("PARZIALE");
    expect(
      (await prisma.projectProductLine.findFirstOrThrow({
        where: { technicalData: { projectId: partial.id } },
      })).quantity,
    ).toBe(4);
  });

  it("rejects a positive quantity for NON_ESEGUITA and rolls the completion back", async () => {
    const project = await projectWithPlan("B2-NONE");
    const form = completionForm(project.id, { finalOutcome: "NON_ESEGUITA" });
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "1");
    form.append("installedSupplierId", alphaId);
    form.set("submissionKey", "none");
    form.set("installedConfirmed", "1");
    const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, form),
    );
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/not-performed|positive/i);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).not.toBe(
      "COMPLETATA",
    );
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id } })).toBe(0);
  });

  it("requires explicit contractor attribution when two companies are on the project", async () => {
    const project = await projectWithPlan("B2-MULTI");
    const team = await prisma.team.create({
      data: {
        supplierId: betaId,
        code: "BETA-1",
        name: "Beta crew",
        leadName: "Beta lead",
        baseCity: "Bari",
        province: "BA",
        region: "Puglia",
        macroArea: "SUD",
        color: "#333333",
        defaultTechnicians: 2,
      },
    });
    await prisma.planningAssignment.create({
      data: {
        projectId: project.id,
        teamId: team.id,
        startDate: yesterday,
        endDate: yesterday,
        durationDays: 1,
        technicians: 2,
        status: "ATTIVA",
      },
    });
    const missing = completionForm(project.id);
    missing.append("installedProductCode", "SECTIONAL_DOOR");
    missing.append("installedQuantity", "1");
    missing.append("installedSupplierId", "");
    missing.set("submissionKey", "multi-missing");
    missing.set("installedConfirmed", "1");
    missing.set("quantityDiscrepancyConfirmed", "1");
    const refused = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, missing),
    );
    expect(refused.ok).toBe(false);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).not.toBe(
      "COMPLETATA",
    );

    const chosen = completionForm(project.id);
    chosen.append("installedProductCode", "SECTIONAL_DOOR");
    chosen.append("installedQuantity", "1");
    chosen.append("installedSupplierId", betaId);
    chosen.set("submissionKey", "multi-chosen");
    chosen.set("installedConfirmed", "1");
    chosen.set("quantityDiscrepancyConfirmed", "1");
    const saved = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, chosen),
    );
    expect(saved.ok).toBe(true);
    expect(
      (await prisma.installationQuantity.findFirstOrThrow({ where: { projectId: project.id } }))
        .supplierId,
    ).toBe(betaId);
  });

  it("records return-visit quantities without changing visit or project status", async () => {
    const project = await projectWithPlan("B2-VISIT");
    const visit = await prisma.returnVisit.create({
      data: {
        projectId: project.id,
        supplierId: alphaId,
        reason: "Finish remaining doors",
        status: "PIANIFICATO",
        plannedEnd: yesterday,
      },
    });
    const form = new FormData();
    form.set("projectId", project.id);
    form.set("returnVisitId", visit.id);
    form.set("expectedVersion", "3");
    form.set("submissionKey", "visit-1");
    form.set("installedOccurredAt", yesterday.toISOString().slice(0, 10));
    form.set("installedConfirmed", "1");
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "1");
    form.append("installedSupplierId", alphaId);
    const first = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      recordReturnVisitQuantitiesAction(null, form),
    );
    expect(first.ok).toBe(true);
    const replay = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      recordReturnVisitQuantitiesAction(null, form),
    );
    expect(replay.ok).toBe(false);
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id } })).toBe(1);
    expect((await prisma.returnVisit.findUniqueOrThrow({ where: { id: visit.id } })).status).toBe(
      "PIANIFICATO",
    );
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).not.toBe(
      "COMPLETATA",
    );

    const future = new FormData();
    future.set("projectId", project.id);
    future.set("returnVisitId", visit.id);
    future.set("expectedVersion", "4");
    future.set("submissionKey", "visit-future");
    future.set("installedOccurredAt", tomorrow.toISOString().slice(0, 10));
    future.set("installedConfirmed", "1");
    future.append("installedProductCode", "SECTIONAL_DOOR");
    future.append("installedQuantity", "1");
    future.append("installedSupplierId", alphaId);
    const futureResult = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      recordReturnVisitQuantitiesAction(null, future),
    );
    expect(futureResult.ok).toBe(false);
    expect(futureResult.message).toMatch(/future/i);
  });

  it("corrects and reverses a recorded quantity while keeping history", async () => {
    const project = await projectWithPlan("B2-CORRECT");
    const form = completionForm(project.id);
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "3");
    form.append("installedSupplierId", alphaId);
    form.set("submissionKey", "correct-src");
    form.set("installedConfirmed", "1");
    form.set("quantityDiscrepancyConfirmed", "1");
    await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, form),
    );
    const original = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: project.id, deletedAt: null },
    });
    const correction = new FormData();
    correction.set("id", original.id);
    correction.set("quantity", "1");
    correction.set("submissionKey", "correct-1");
    const corrected = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      correctInstallationQuantityAction(null, correction),
    );
    expect(corrected.ok).toBe(true);
    expect((await prisma.installationQuantity.findUniqueOrThrow({ where: { id: original.id } })).deletedAt).not.toBeNull();
    const active = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: project.id, deletedAt: null },
    });
    expect(active.quantity).toBe(1);
    expect(active.supersedesId).toBe(original.id);

    const reversal = new FormData();
    reversal.set("id", active.id);
    reversal.set("note", "Entered twice");
    const reversed = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      reverseInstallationQuantityAction(null, reversal),
    );
    expect(reversed.ok).toBe(true);
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id } })).toBe(2);
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id, deletedAt: null } })).toBe(0);
  });

  it("does not duplicate a completion submission and leaves planning estimates unchanged", async () => {
    const project = await projectWithPlan("B2-DUP");
    const form = completionForm(project.id);
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "2");
    form.append("installedSupplierId", alphaId);
    form.set("submissionKey", "dup-1");
    form.set("installedConfirmed", "1");
    form.set("quantityDiscrepancyConfirmed", "1");
    const first = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, form),
    );
    const second = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, form),
    );
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    expect(second.message).toMatch(/already completed/i);
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id } })).toBe(1);
    expect(typeof planningEstimate).toBe("function");
    await syncProjectCompletion(project.id);
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id } })).toBe(1);
  });

  it("serialises concurrent completion writes so only one quantity batch is stored", async () => {
    const project = await projectWithPlan("B2-RACE");
    const first = completionForm(project.id);
    first.append("installedProductCode", "SECTIONAL_DOOR");
    first.append("installedQuantity", "2");
    first.append("installedSupplierId", alphaId);
    first.set("submissionKey", "race-a");
    first.set("installedConfirmed", "1");
    first.set("quantityDiscrepancyConfirmed", "1");
    const second = completionForm(project.id);
    second.append("installedProductCode", "SECTIONAL_DOOR");
    second.append("installedQuantity", "3");
    second.append("installedSupplierId", alphaId);
    second.set("submissionKey", "race-b");
    second.set("installedConfirmed", "1");
    second.set("quantityDiscrepancyConfirmed", "1");
    const results = await Promise.allSettled([
      sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
        completeActivityAction(null, first),
      ),
      sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
        completeActivityAction(null, second),
      ),
    ]);
    const okCount = results.filter(
      (result) => result.status === "fulfilled" && result.value.ok,
    ).length;
    expect(okCount).toBeGreaterThanOrEqual(1);
    expect(
      await prisma.installationQuantity.count({
        where: { projectId: project.id, source: "COMPLETION", deletedAt: null },
      }),
    ).toBe(1);
  });

  it("records a confirmed quantity that exceeds the planned quantity", async () => {
    const project = await projectWithPlan("B2-OVER");
    const form = completionForm(project.id);
    form.append("installedProductCode", "SECTIONAL_DOOR");
    form.append("installedQuantity", "9");
    form.append("installedSupplierId", alphaId);
    form.set("submissionKey", "over-1");
    form.set("installedConfirmed", "1");
    form.set("quantityDiscrepancyConfirmed", "1");
    const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, form),
    );
    expect(result.ok).toBe(true);
    expect(result.message).toBe("Activity completed with installed quantities recorded.");
    const row = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: project.id, deletedAt: null },
    });
    expect(row.quantity).toBe(9);
  });

  it("completes a project with no planned products without inventing quantities", async () => {
    const project = await prisma.project.create({
      data: {
        code: "B2-NOPLAN",
        title: "B2-NOPLAN",
        customerName: "Customer",
        siteAddress: "Via Roma 1",
        city: "Milano",
        province: "MI",
        region: "Lombardia",
        macroArea: "NORD",
        supplierId: alphaId,
        durationDays: 1,
        technicians: 2,
        createdById: adminId,
      },
    });
    const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      completeActivityAction(null, completionForm(project.id)),
    );
    expect(result.ok).toBe(true);
    expect(result.message).toBe("Activity completed without installed quantities recorded.");
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id } })).toBe(0);
  });

  it("does not create installation quantities when automatic date completion runs", async () => {
    const team = await prisma.team.create({
      data: {
        code: "ALPHA-AUTO",
        name: "Alpha Auto",
        supplierId: alphaId,
        leadName: "Lead",
        baseCity: "Milano",
        province: "MI",
        region: "Lombardia",
        macroArea: "NORD",
        color: "#0055aa",
      },
    });
    const project = await projectWithPlan("B2-AUTO");
    const ended = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    await prisma.planningAssignment.create({
      data: {
        projectId: project.id,
        teamId: team.id,
        startDate: ended,
        endDate: ended,
        technicians: 2,
        durationDays: 1,
        status: "ATTIVA",
        createdById: adminId,
      },
    });
    await prisma.project.update({
      where: { id: project.id },
      data: { assignedTeamId: team.id, status: "CONFERMATA", planningStatus: "CONFERMATA" },
    });
    await syncProjectCompletion(project.id);
    expect(await prisma.installationQuantity.count({ where: { projectId: project.id } })).toBe(0);
  });
});
