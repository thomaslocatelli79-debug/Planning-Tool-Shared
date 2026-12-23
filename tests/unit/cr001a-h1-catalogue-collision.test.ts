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
const dir = mkdtempSync(path.join(tmpdir(), "cr001a-h1-"));
process.env.DATABASE_URL = `file:${path.join(dir, "h1.db").replace(/\\/g, "/")}`;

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

function optionForm(input: {
  code: string;
  label: string;
  id?: string;
  category?: string;
}) {
  const form = new FormData();
  form.set("category", input.category ?? "PRODUCT_TYPE");
  form.set("code", input.code);
  form.set("label", input.label);
  form.set("isActive", "1");
  if (input.id) form.set("id", input.id);
  return form;
}

describe("CR-001A-H1 catalogue code collision", () => {
  let saveConfigOptionAction: typeof import("@/app/actions/personalizzazione").saveConfigOptionAction;
  let deactivateConfigOptionAction: typeof import("@/app/actions/personalizzazione").deactivateConfigOptionAction;
  let updateTechnicalDataAction: typeof import("@/app/actions/projects").updateTechnicalDataAction;
  let adminId = "";
  let plannerId = "";
  let projectId = "";
  let legacyLineId = "";
  let archivedLineId = "";

  beforeAll(async () => {
    execSync("npx prisma migrate deploy", {
      cwd: process.cwd(),
      env: process.env,
      stdio: "pipe",
    });
    ({ prisma } = await import("@/lib/db"));
    await prisma.role.createMany({
      data: [
        { code: "ADMIN", label: "Administrator", description: "Administrator" },
        { code: "PLANNER", label: "Planner", description: "Planner" },
      ],
    });
    const admin = await prisma.user.create({
      data: {
        email: "admin-h1@local.test",
        username: "admin-h1",
        fullName: "Administrator",
        passwordHash: "not-a-login",
        role: "ADMIN",
      },
    });
    const planner = await prisma.user.create({
      data: {
        email: "planner-h1@local.test",
        username: "planner-h1",
        fullName: "Planner",
        passwordHash: "not-a-login",
        role: "PLANNER",
      },
    });
    adminId = admin.id;
    plannerId = planner.id;
    const project = await prisma.project.create({
      data: {
        code: "H1-001",
        title: "Collision guard",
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
    projectId = project.id;
    const technical = await prisma.projectTechnicalData.create({
      data: { projectId, technicalNotes: "Keep", createdById: plannerId },
    });
    const legacy = await prisma.projectProductLine.create({
      data: {
        technicalDataId: technical.id,
        category: "OLD_LINE",
        description: "legacy",
        quantity: 4,
        width: 80,
        estimatedDays: 2,
      },
    });
    const archived = await prisma.projectProductLine.create({
      data: {
        technicalDataId: technical.id,
        category: "ARCHIVED_LINE",
        description: "archived legacy",
        quantity: 1,
        estimatedDays: 3,
        deletedAt: new Date(),
        status: "ARCHIVIATA",
      },
    });
    legacyLineId = legacy.id;
    archivedLineId = archived.id;
    ({ saveConfigOptionAction, deactivateConfigOptionAction } = await import(
      "@/app/actions/personalizzazione"
    ));
    ({ updateTechnicalDataAction } = await import("@/app/actions/projects"));
  }, 120_000);

  afterAll(async () => {
    await prisma.$disconnect();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    await rm(dir, { recursive: true, force: true });
  });

  it("creates a product type that does not match a project line", async () => {
    const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      saveConfigOptionAction(null, optionForm({ code: "sectional door", label: "Sectional door" })),
    );
    expect(result.ok).toBe(true);
    const option = await prisma.configOption.findUniqueOrThrow({
      where: { category_code: { category: "PRODUCT_TYPE", code: "SECTIONAL_DOOR" } },
    });
    expect(option.label).toBe("Sectional door");
    expect(option.isActive).toBe(true);
  });

  it("rejects a code that matches an active or archived legacy line", async () => {
    const actor = sessionUser(adminId, "Administrator", "ADMIN");
    const active = await sessionAls.run(actor, () =>
      saveConfigOptionAction(null, optionForm({ code: "old line", label: "Old line" })),
    );
    const archived = await sessionAls.run(actor, () =>
      saveConfigOptionAction(null, optionForm({ code: "ARCHIVED_LINE", label: "Archived" })),
    );
    expect(active.ok).toBe(false);
    expect(archived.ok).toBe(false);
    if (!active.ok) {
      expect(active.message).toMatch(/already used by an existing project line/i);
    }
    const options = await prisma.configOption.count({
      where: { category: "PRODUCT_TYPE", code: { in: ["OLD_LINE", "ARCHIVED_LINE"] } },
    });
    expect(options).toBe(0);
  });

  it("does not let a repeated or overlapping create bypass the rejection", async () => {
    const actor = sessionUser(adminId, "Administrator", "ADMIN");
    const [first, second] = await Promise.all([
      sessionAls.run(actor, () =>
        saveConfigOptionAction(null, optionForm({ code: "OLD_LINE", label: "Again" })),
      ),
      sessionAls.run(actor, () =>
        saveConfigOptionAction(null, optionForm({ code: "old_line", label: "Again" })),
      ),
    ]);
    expect(first.ok).toBe(false);
    expect(second.ok).toBe(false);
    expect(
      await prisma.configOption.count({
        where: { category: "PRODUCT_TYPE", code: "OLD_LINE" },
      }),
    ).toBe(0);
  });

  it("keeps the stored code when a label is edited and ignores a posted code change", async () => {
    const option = await prisma.configOption.findUniqueOrThrow({
      where: { category_code: { category: "PRODUCT_TYPE", code: "SECTIONAL_DOOR" } },
    });
    const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () =>
      saveConfigOptionAction(
        null,
        optionForm({
          id: option.id,
          code: "OLD_LINE",
          label: "Sectional door revised",
        }),
      ),
    );
    expect(result.ok).toBe(true);
    const stored = await prisma.configOption.findUniqueOrThrow({ where: { id: option.id } });
    expect(stored.code).toBe("SECTIONAL_DOOR");
    expect(stored.label).toBe("Sectional door revised");
  });

  it("deactivates a catalogue entry without changing project lines", async () => {
    const option = await prisma.configOption.findUniqueOrThrow({
      where: { category_code: { category: "PRODUCT_TYPE", code: "SECTIONAL_DOOR" } },
    });
    const result = await sessionAls.run(sessionUser(adminId, "Administrator", "ADMIN"), () => {
      const form = new FormData();
      form.set("id", option.id);
      return deactivateConfigOptionAction(null, form);
    });
    expect(result.ok).toBe(true);
    const stored = await prisma.configOption.findUniqueOrThrow({ where: { id: option.id } });
    expect(stored.isActive).toBe(false);
    expect(stored.deletedAt).toBeNull();
  });

  it("still saves technical data and keeps planned and legacy quantities", async () => {
    const technical = await prisma.projectTechnicalData.findUniqueOrThrow({
      where: { projectId },
    });
    await prisma.projectProductLine.create({
      data: {
        technicalDataId: technical.id,
        category: "SECTIONAL_DOOR",
        quantity: 4,
        estimatedDays: null,
      },
    });
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("version", "1");
    form.set("technicalNotes", "Keep");
    form.append("offeredProduct", "SECTIONAL_DOOR");
    form.append("productCode", "SECTIONAL_DOOR");
    form.set("quantity_SECTIONAL_DOOR", "4");
    const result = await sessionAls.run(sessionUser(plannerId, "Planner", "PLANNER"), () =>
      updateTechnicalDataAction(null, form),
    );
    expect(result.ok).toBe(true);
    const lines = await prisma.projectProductLine.findMany({
      where: { technicalDataId: technical.id },
    });
    const legacy = lines.find((line) => line.id === legacyLineId);
    const archived = lines.find((line) => line.id === archivedLineId);
    const planned = lines.find((line) => line.category === "SECTIONAL_DOOR");
    expect(legacy).toMatchObject({
      category: "OLD_LINE",
      description: "legacy",
      quantity: 4,
      width: 80,
      estimatedDays: 2,
      deletedAt: null,
    });
    expect(archived?.category).toBe("ARCHIVED_LINE");
    expect(archived?.deletedAt).not.toBeNull();
    expect(archived?.estimatedDays).toBe(3);
    expect(planned).toMatchObject({ quantity: 4, estimatedDays: null, deletedAt: null });
    const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    expect(project.durationDays).toBe(4);
    expect(project.technicians).toBe(2);
  });

  it("blocks a planner from changing the catalogue", async () => {
    const before = await prisma.configOption.count({ where: { category: "PRODUCT_TYPE" } });
    const result = await sessionAls.run(sessionUser(plannerId, "Planner", "PLANNER"), () =>
      saveConfigOptionAction(null, optionForm({ code: "NEW_GATE", label: "Gate" })),
    );
    expect(result.ok).toBe(false);
    expect(await prisma.configOption.count({ where: { category: "PRODUCT_TYPE" } })).toBe(before);
  });
});
