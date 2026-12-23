import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/session";
import { sessionAls } from "./p1-session-store";
import {
  buildProductChoices,
  parsePlannedProductForm,
} from "@/lib/services/planned-products";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: () => undefined }));
vi.mock("@/lib/auth/session", async () => {
  const { sessionAls: store } = await import("./p1-session-store");
  return { readSession: async () => store.getStore() ?? null };
});

const previousDatabaseUrl = process.env.DATABASE_URL;
const dir = mkdtempSync(path.join(tmpdir(), "cr001a-"));
const databaseFile = path.join(dir, "cr001a.db");
process.env.DATABASE_URL = `file:${databaseFile.replace(/\\/g, "/")}`;

let prisma: import("@prisma/client").PrismaClient;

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

function technicalForm(
  projectId: string,
  version: number,
  products: { code: string; quantity: number | string }[] = [],
  offered: string[] = products.map((product) => String(product.code)),
) {
  const form = new FormData();
  form.set("projectId", projectId);
  form.set("version", String(version));
  form.set("technicalNotes", "Existing note");
  for (const name of [
    "dismantlingRequired",
    "electricalConnections",
    "wiringInterlocks",
    "testingRequired",
    "workAtHeight",
    "specialEnvironment",
    "nightWork",
    "weekendWork",
  ]) {
    form.set(name, "");
  }
  for (const code of offered) form.append("offeredProduct", code);
  for (const product of products) {
    form.append("productCode", product.code);
    form.set(`quantity_${product.code}`, String(product.quantity));
  }
  return form;
}

describe("CR-001A planned products", () => {
  let updateTechnicalDataAction: typeof import("@/app/actions/projects").updateTechnicalDataAction;
  let plannerId = "";
  let viewerId = "";
  let projectId = "";
  let version = 1;

  beforeAll(async () => {
    execSync("npx prisma migrate deploy", {
      cwd: process.cwd(),
      env: process.env,
      stdio: "pipe",
    });
    ({ prisma } = await import("@/lib/db"));
    await prisma.role.createMany({
      data: [
        { code: "PLANNER", label: "Planner", description: "Planner" },
        { code: "VIEWER", label: "Viewer", description: "Viewer" },
      ],
    });
    const planner = await prisma.user.create({
      data: {
        email: "planner-cr001a@local.test",
        username: "planner-cr001a",
        fullName: "Luca Bertani",
        passwordHash: "not-a-login",
        role: "PLANNER",
      },
    });
    const viewer = await prisma.user.create({
      data: {
        email: "viewer-cr001a@local.test",
        username: "viewer-cr001a",
        fullName: "Viewer",
        passwordHash: "not-a-login",
        role: "VIEWER",
      },
    });
    plannerId = planner.id;
    viewerId = viewer.id;
    const project = await prisma.project.create({
      data: {
        code: "CR001A-001",
        title: "Planned products",
        customerName: "Customer",
        siteAddress: "Via Roma 1",
        city: "Milano",
        province: "MI",
        region: "Lombardia",
        macroArea: "NORD",
        status: "BOZZA",
        plannerId,
        durationDays: 4,
        technicians: 2,
        version: 1,
        createdById: plannerId,
      },
    });
    projectId = project.id;
    const technical = await prisma.projectTechnicalData.create({
      data: { projectId, totalProducts: 9, createdById: plannerId },
    });
    await prisma.projectProductLine.create({
      data: {
        technicalDataId: technical.id,
        category: "LEGACY",
        description: "Existing free-text line",
        quantity: 4,
        width: 80,
        estimatedDays: 2,
      },
    });
    await prisma.configOption.createMany({
      data: [
        {
          category: "PRODUCT_TYPE",
          code: "SECTIONAL_DOOR",
          label: "Sectional door",
          sortOrder: 1,
          isActive: true,
        },
        {
          category: "PRODUCT_TYPE",
          code: "ROLLER_SHUTTER",
          label: "Roller shutter",
          sortOrder: 2,
          isActive: false,
        },
      ],
    });
    ({ updateTechnicalDataAction } = await import("@/app/actions/projects"));
  }, 120_000);

  afterAll(async () => {
    await prisma.$disconnect();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    await rm(dir, { recursive: true, force: true });
  });

  it("keeps an empty catalogue usable and shows a saved inactive product", () => {
    expect(
      buildProductChoices([], []).map((choice) => choice.code),
    ).toEqual([]);
    const choices = buildProductChoices(
      [
        { code: "SECTIONAL_DOOR", label: "Sectional door", isActive: true, sortOrder: 1 },
        { code: "ROLLER_SHUTTER", label: "Roller shutter", isActive: false, sortOrder: 2 },
      ],
      [{ code: "ROLLER_SHUTTER", quantity: 5 }],
    );
    expect(choices.map((choice) => [choice.code, choice.inactive, choice.quantity])).toEqual([
      ["SECTIONAL_DOOR", false, null],
      ["ROLLER_SHUTTER", true, 5],
    ]);
    const withoutLegacy = buildProductChoices(
      [
        { code: "SECTIONAL_DOOR", label: "Sectional door", isActive: true, sortOrder: 1 },
        { code: "ROLLER_SHUTTER", label: "Roller shutter", isActive: false, sortOrder: 2 },
      ],
      [
        { code: "ROLLER_SHUTTER", quantity: 5 },
        { code: "OLD_FREE_TEXT", quantity: 9 },
      ],
    );
    expect(withoutLegacy.map((choice) => choice.code)).toEqual([
      "SECTIONAL_DOOR",
      "ROLLER_SHUTTER",
    ]);
  });

  it("rejects a quantity that is not a positive whole number", () => {
    expect(() =>
      parsePlannedProductForm(technicalForm(projectId, 1, [{ code: "SECTIONAL_DOOR", quantity: "0" }])),
    ).toThrow(/whole quantity/i);
    expect(() =>
      parsePlannedProductForm(
        technicalForm(projectId, 1, [{ code: "SECTIONAL_DOOR", quantity: "1.5" }]),
      ),
    ).toThrow(/whole quantity/i);
  });

  it("saves a planned quantity without changing duration, crew or historical days", async () => {
    const before = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    const result = await sessionAls.run(
      sessionUser(plannerId, "Luca Bertani", "PLANNER"),
      () =>
        updateTechnicalDataAction(
          null,
          technicalForm(projectId, version, [{ code: "SECTIONAL_DOOR", quantity: 3 }]),
        ),
    );
    expect(result.ok).toBe(true);
    version = 2;
    const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    expect(project.version).toBe(2);
    expect(project.title).toBe(before.title);
    expect(project.status).toBe(before.status);
    expect(project.durationDays).toBe(4);
    expect(project.technicians).toBe(2);
    const lines = await prisma.projectProductLine.findMany({ orderBy: { category: "asc" } });
    const legacy = lines.find((line) => line.category === "LEGACY");
    const door = lines.find((line) => line.category === "SECTIONAL_DOOR");
    expect(legacy?.deletedAt).toBeNull();
    expect(legacy?.quantity).toBe(4);
    expect(legacy?.description).toBe("Existing free-text line");
    expect(legacy?.width).toBe(80);
    expect(legacy?.estimatedDays).toBe(2);
    expect(door?.quantity).toBe(3);
    expect(door?.estimatedDays).toBeNull();
    expect(door?.deletedAt).toBeNull();
    const { planningEstimate } = await import("@/lib/services/suggestions");
    const suggestion = planningEstimate({
      durationDays: project.durationDays,
      technicians: project.technicians,
      technicalData: {
        weekendWork: false,
        agreedDurationDays: null,
        suggestedDurationDays: null,
        suggestedTechnicians: null,
        productLines: lines,
      },
    } as never);
    expect(suggestion.durationDays).toBe(4);
    expect(suggestion.technicians).toBe(2);
  });

  it("rejects a stale technical save and keeps the stored quantity", async () => {
    const result = await sessionAls.run(
      sessionUser(plannerId, "Luca Bertani", "PLANNER"),
      () =>
        updateTechnicalDataAction(
          null,
          technicalForm(projectId, 1, [{ code: "SECTIONAL_DOOR", quantity: 9 }]),
        ),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/another user has changed/i);
    const door = await prisma.projectProductLine.findFirstOrThrow({
      where: { category: "SECTIONAL_DOOR", deletedAt: null },
    });
    expect(door.quantity).toBe(3);
    const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    expect(project.version).toBe(2);
  });

  it("updates a quantity and can deselect the product without deleting its history", async () => {
    const actor = sessionUser(plannerId, "Luca Bertani", "PLANNER");
    const updated = await sessionAls.run(actor, () =>
      updateTechnicalDataAction(
        null,
        technicalForm(projectId, version, [{ code: "SECTIONAL_DOOR", quantity: 6 }]),
      ),
    );
    expect(updated.ok).toBe(true);
    version = 3;
    const cleared = await sessionAls.run(actor, () =>
      updateTechnicalDataAction(null, technicalForm(projectId, version, [], ["SECTIONAL_DOOR"])),
    );
    expect(cleared.ok).toBe(true);
    version = 4;
    const door = await prisma.projectProductLine.findFirstOrThrow({
      where: { category: "SECTIONAL_DOOR" },
    });
    expect(door.deletedAt).not.toBeNull();
    expect(door.quantity).toBe(6);
    expect(door.estimatedDays).toBeNull();
    const legacy = await prisma.projectProductLine.findFirstOrThrow({
      where: { category: "LEGACY" },
    });
    expect(legacy.deletedAt).toBeNull();
    expect(legacy.quantity).toBe(4);
    expect(legacy.estimatedDays).toBe(2);
  });

  it("keeps a deactivated catalogue product readable and editable on the project", async () => {
    await prisma.configOption.update({
      where: { category_code: { category: "PRODUCT_TYPE", code: "SECTIONAL_DOOR" } },
      data: { isActive: false },
    });
    const result = await sessionAls.run(
      sessionUser(plannerId, "Luca Bertani", "PLANNER"),
      () =>
        updateTechnicalDataAction(
          null,
          technicalForm(projectId, version, [{ code: "SECTIONAL_DOOR", quantity: 2 }]),
        ),
    );
    expect(result.ok).toBe(false);
    await prisma.projectProductLine.updateMany({
      where: { category: "SECTIONAL_DOOR" },
      data: { deletedAt: null, status: "ATTIVA" },
    });
    const retained = await sessionAls.run(
      sessionUser(plannerId, "Luca Bertani", "PLANNER"),
      () =>
        updateTechnicalDataAction(
          null,
          technicalForm(projectId, version, [{ code: "SECTIONAL_DOOR", quantity: 2 }]),
        ),
    );
    expect(retained.ok).toBe(true);
    version += 1;
    const door = await prisma.projectProductLine.findFirstOrThrow({
      where: { category: "SECTIONAL_DOOR", deletedAt: null },
    });
    expect(door.quantity).toBe(2);
  });

  it("does not let a viewer change planned products", async () => {
    const before = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    const result = await sessionAls.run(
      sessionUser(viewerId, "Viewer", "VIEWER"),
      () =>
        updateTechnicalDataAction(
          null,
          technicalForm(projectId, version, [{ code: "SECTIONAL_DOOR", quantity: 8 }]),
        ),
    );
    expect(result.ok).toBe(false);
    const after = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    expect(after.version).toBe(before.version);
  });

  it("does not create two active lines for the same product", async () => {
    const form = technicalForm(projectId, version, [{ code: "SECTIONAL_DOOR", quantity: 1 }]);
    form.append("productCode", "SECTIONAL_DOOR");
    const result = await sessionAls.run(
      sessionUser(plannerId, "Luca Bertani", "PLANNER"),
      () => updateTechnicalDataAction(null, form),
    );
    expect(result.ok).toBe(false);
    const active = await prisma.projectProductLine.count({
      where: { category: "SECTIONAL_DOOR", deletedAt: null },
    });
    expect(active).toBe(1);
  });

  it("leaves legacy lines and hidden inactive products unchanged", async () => {
    const project = await prisma.project.create({
      data: {
        code: "CR001A-LEGACY",
        title: "Legacy protection",
        customerName: "Customer",
        siteAddress: "Via Roma 1",
        city: "Milano",
        province: "MI",
        region: "Lombardia",
        macroArea: "NORD",
        durationDays: 4,
        technicians: 2,
        version: 1,
        createdById: plannerId,
      },
    });
    const technical = await prisma.projectTechnicalData.create({
      data: { projectId: project.id, createdById: plannerId },
    });
    await prisma.projectProductLine.create({
      data: {
        technicalDataId: technical.id,
        category: "OLD_FREE_TEXT",
        description: "legacy",
        quantity: 8,
        width: 12,
        estimatedDays: 3,
      },
    });
    await prisma.projectProductLine.create({
      data: {
        technicalDataId: technical.id,
        category: "ROLLER_SHUTTER",
        description: "hidden shutter",
        quantity: 5,
        estimatedDays: 1,
      },
    });
    await prisma.configOption.create({
      data: {
        category: "PRODUCT_TYPE",
        code: "GATE",
        label: "Gate",
        sortOrder: 3,
        isActive: true,
      },
    });
    const actor = sessionUser(plannerId, "Luca Bertani", "PLANNER");
    const emptyCatalogue = await sessionAls.run(actor, () =>
      updateTechnicalDataAction(null, technicalForm(project.id, 1, [], [])),
    );
    expect(emptyCatalogue.ok).toBe(true);
    const hidden = await sessionAls.run(actor, () =>
      updateTechnicalDataAction(
        null,
        technicalForm(project.id, 2, [{ code: "GATE", quantity: 2 }], ["GATE"]),
      ),
    );
    expect(hidden.ok).toBe(true);
    const lines = await prisma.projectProductLine.findMany({
      where: { technicalDataId: technical.id },
      orderBy: { category: "asc" },
    });
    const legacy = lines.find((line) => line.category === "OLD_FREE_TEXT");
    const shutter = lines.find((line) => line.category === "ROLLER_SHUTTER");
    const door = lines.find((line) => line.category === "GATE");
    expect(legacy).toMatchObject({
      description: "legacy",
      quantity: 8,
      width: 12,
      estimatedDays: 3,
      deletedAt: null,
    });
    expect(shutter).toMatchObject({
      description: "hidden shutter",
      quantity: 5,
      estimatedDays: 1,
      deletedAt: null,
    });
    expect(door).toMatchObject({ quantity: 2, estimatedDays: null, deletedAt: null });
    const removed = await sessionAls.run(actor, () =>
      updateTechnicalDataAction(
        null,
        technicalForm(project.id, 3, [], ["GATE"]),
      ),
    );
    expect(removed.ok).toBe(true);
    const after = await prisma.projectProductLine.findMany({
      where: { technicalDataId: technical.id },
    });
    expect(after.find((line) => line.category === "GATE")?.deletedAt).not.toBeNull();
    expect(after.find((line) => line.category === "OLD_FREE_TEXT")?.deletedAt).toBeNull();
    expect(after.find((line) => line.category === "ROLLER_SHUTTER")?.deletedAt).toBeNull();
    const stored = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    const { planningEstimate } = await import("@/lib/services/suggestions");
    const suggestion = planningEstimate({
      durationDays: stored.durationDays,
      technicians: stored.technicians,
      technicalData: { productLines: after },
    } as never);
    expect(suggestion.durationDays).toBe(4);
    expect(suggestion.technicians).toBe(2);
    const stale = await sessionAls.run(actor, () =>
      updateTechnicalDataAction(
        null,
        technicalForm(project.id, 3, [{ code: "GATE", quantity: 9 }], ["GATE"]),
      ),
    );
    expect(stale.ok).toBe(false);
    const doorAfter = await prisma.projectProductLine.findFirstOrThrow({
      where: { technicalDataId: technical.id, category: "GATE" },
    });
    expect(doorAfter.quantity).toBe(2);
    expect(doorAfter.deletedAt).not.toBeNull();
  });

  it("rejects a duplicate catalogue code and keeps the existing identifier", async () => {
    await prisma.role.create({
      data: { code: "ADMIN", label: "Administrator", description: "Administrator" },
    });
    const admin = await prisma.user.create({
      data: {
        email: "admin-cr001a@local.test",
        username: "admin-cr001a",
        fullName: "Administrator",
        passwordHash: "not-a-login",
        role: "ADMIN",
      },
    });
    const { saveConfigOptionAction } = await import("@/app/actions/personalizzazione");
    const form = new FormData();
    form.set("category", "PRODUCT_TYPE");
    form.set("code", "sectional door");
    form.set("label", "Another sectional door");
    form.set("isActive", "1");
    const result = await sessionAls.run(
      sessionUser(admin.id, admin.fullName, "ADMIN"),
      () => saveConfigOptionAction(null, form),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/already in the catalogue/i);
    const rows = await prisma.configOption.findMany({
      where: { category: "PRODUCT_TYPE", code: "SECTIONAL_DOOR" },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.isActive).toBe(false);
  });
});
