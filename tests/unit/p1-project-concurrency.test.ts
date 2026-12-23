import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/lib/errors";
import type { SessionUser } from "@/lib/auth/session";
import { sessionAls } from "./p1-session-store";

vi.mock("@/lib/auth/session", async () => {
  const { sessionAls: store } = await import("./p1-session-store");
  return {
    readSession: async () => store.getStore() ?? null,
  };
});

vi.mock("next/cache", () => ({
  revalidatePath: () => undefined,
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const dbDir = mkdtempSync(path.join(tmpdir(), "p1-project-concurrency-"));
const dbFile = path.join(dbDir, "p1.db");
const previousDatabaseUrl = process.env.DATABASE_URL;
process.env.DATABASE_URL = `file:${dbFile.replace(/\\/g, "/")}`;

type UpdateAction = (
  state: ActionResult | null,
  formData: FormData,
) => Promise<ActionResult>;

let updateProjectAction: UpdateAction;
let prisma: import("@prisma/client").PrismaClient;

const CONFLICT =
  "Another user has changed this data in the meantime. Reload the page to see the updated version.";

function user(partial: Pick<SessionUser, "id" | "fullName" | "role">): SessionUser {
  return {
    id: partial.id,
    email: `${partial.id}@local.test`,
    username: partial.id,
    fullName: partial.fullName,
    role: partial.role,
    supplierId: null,
    supplierName: null,
    mustChangePassword: false,
    sessionId: `session-${partial.id}`,
  };
}

function asUser<T>(actor: SessionUser, run: () => Promise<T>): Promise<T> {
  return sessionAls.run(actor, run);
}

function projectForm(
  project: {
    id: string;
    code: string;
    title: string;
    customerName: string;
    siteAddress: string;
    city: string;
    province: string;
    region: string;
    macroArea: string;
    supplierId?: string | null;
  },
  options?: { title?: string; version?: number | null; supplierId?: string | null },
): FormData {
  const form = new FormData();
  form.set("projectId", project.id);
  form.set("code", project.code);
  form.set("title", options?.title ?? project.title);
  form.set("customerName", project.customerName);
  form.set("siteAddress", project.siteAddress);
  form.set("city", project.city);
  form.set("province", project.province);
  form.set("region", project.region);
  form.set("macroArea", project.macroArea);
  form.set("priority", "NORMALE");
  const supplierId =
    options && "supplierId" in options ? options.supplierId : project.supplierId;
  if (supplierId) form.set("supplierId", supplierId);
  if (options?.version !== null) {
    form.set("version", String(options?.version ?? 1));
  }
  return form;
}

async function createProject(code: string, supplierId?: string) {
  return prisma.project.create({
    data: {
      code,
      title: `${code} original`,
      customerName: "Customer",
      siteAddress: "Via Roma 1",
      city: "Milano",
      province: "MI",
      region: "Lombardia",
      macroArea: "NORD",
      supplierId: supplierId ?? null,
      version: 1,
    },
  });
}

beforeAll(async () => {
  execSync("npx prisma migrate deploy", {
    cwd: path.resolve(__dirname, "../.."),
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
    stdio: "pipe",
  });
  const actions = await import("@/app/actions/projects");
  const db = await import("@/lib/db");
  updateProjectAction = actions.updateProjectAction;
  prisma = db.prisma;

  await prisma.role.createMany({
    data: [
      { code: "PLANNER", label: "Planner", description: "Planner" },
      { code: "OPERATIONS_MANAGER", label: "Operations", description: "Operations" },
      { code: "VIEWER", label: "Viewer", description: "Viewer" },
    ],
  });
  await prisma.user.createMany({
    data: [
      {
        id: "user-a",
        email: "user-a@local.test",
        username: "user-a",
        fullName: "Planner A",
        passwordHash: "not-a-login",
        role: "PLANNER",
      },
      {
        id: "user-b",
        email: "user-b@local.test",
        username: "user-b",
        fullName: "Operations B",
        passwordHash: "not-a-login",
        role: "OPERATIONS_MANAGER",
      },
      {
        id: "user-v",
        email: "user-v@local.test",
        username: "user-v",
        fullName: "Viewer",
        passwordHash: "not-a-login",
        role: "VIEWER",
      },
    ],
  });
}, 120_000);

afterAll(async () => {
  await prisma?.$disconnect();
  if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = previousDatabaseUrl;
});

describe("P1 project update concurrency", () => {
  const planner = user({ id: "user-a", fullName: "Planner A", role: "PLANNER" });
  const operations = user({
    id: "user-b",
    fullName: "Operations B",
    role: "OPERATIONS_MANAGER",
  });
  const viewer = user({ id: "user-v", fullName: "Viewer", role: "VIEWER" });

  it("accepts one save and rejects the other stale version, in both orders", async () => {
    for (const [code, first, second, firstTitle, secondTitle] of [
      ["P1-ORDER-A", planner, operations, "Saved by A", "Saved by B"],
      ["P1-ORDER-B", operations, planner, "Saved by B first", "Saved by A second"],
    ] as const) {
      const project = await createProject(code);
      const base = {
        id: project.id,
        code: project.code,
        title: project.title,
        customerName: project.customerName,
        siteAddress: project.siteAddress,
        city: project.city,
        province: project.province,
        region: project.region,
        macroArea: project.macroArea,
      };

      const firstResult = await asUser(first, () =>
        updateProjectAction(null, projectForm(base, { title: firstTitle, version: 1 })),
      );
      const secondResult = await asUser(second, () =>
        updateProjectAction(null, projectForm(base, { title: secondTitle, version: 1 })),
      );

      expect(firstResult).toMatchObject({ ok: true, message: "Project updated." });
      expect(secondResult).toMatchObject({
        ok: false,
        code: "CONFLITTO_MODIFICHE",
        message: CONFLICT,
      });

      const stored = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
      expect(stored.title).toBe(firstTitle);
      expect(stored.version).toBe(2);
      expect(stored.customerName).toBe("Customer");

      const audits = await prisma.auditLog.findMany({
        where: { entityId: project.id, action: "MODIFICA_COMMESSA" },
      });
      expect(audits).toHaveLength(1);
      expect(audits[0]?.userId).toBe(first.id);
      const notifications = await prisma.notification.count({
        where: { projectId: project.id },
      });
      expect(notifications).toBe(0);
    }
  });

  it("lets the following save succeed with the new version", async () => {
    const project = await createProject("P1-NEXT");
    const base = {
      id: project.id,
      code: project.code,
      title: project.title,
      customerName: project.customerName,
      siteAddress: project.siteAddress,
      city: project.city,
      province: project.province,
      region: project.region,
      macroArea: project.macroArea,
    };
    const first = await asUser(planner, () =>
      updateProjectAction(null, projectForm(base, { title: "First", version: 1 })),
    );
    const second = await asUser(operations, () =>
      updateProjectAction(null, projectForm(base, { title: "Second", version: 2 })),
    );
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    const stored = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(stored.title).toBe("Second");
    expect(stored.version).toBe(3);
  });

  it("rejects a missing version without writing", async () => {
    const project = await createProject("P1-NO-VERSION");
    const result = await asUser(planner, () =>
      updateProjectAction(
        null,
        projectForm(
          {
            id: project.id,
            code: project.code,
            title: project.title,
            customerName: project.customerName,
            siteAddress: project.siteAddress,
            city: project.city,
            province: project.province,
            region: project.region,
            macroArea: project.macroArea,
          },
          { title: "Should not stick", version: null },
        ),
      ),
    );
    expect(result).toMatchObject({ ok: false, code: "CONFLITTO_MODIFICHE" });
    const stored = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(stored.title).toBe(project.title);
    expect(stored.version).toBe(1);
    expect(
      await prisma.auditLog.count({
        where: { entityId: project.id, action: "MODIFICA_COMMESSA" },
      }),
    ).toBe(0);
  });

  it("keeps authorization in front of the write", async () => {
    const project = await createProject("P1-VIEWER");
    const result = await asUser(viewer, () =>
      updateProjectAction(
        null,
        projectForm(
          {
            id: project.id,
            code: project.code,
            title: project.title,
            customerName: project.customerName,
            siteAddress: project.siteAddress,
            city: project.city,
            province: project.province,
            region: project.region,
            macroArea: project.macroArea,
          },
          { title: "Viewer edit", version: 1 },
        ),
      ),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("PERMESSO_NEGATO");
    const stored = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(stored.title).toBe(project.title);
    expect(stored.version).toBe(1);
  });

  it("does not apply supplier side effects from a rejected stale save", async () => {
    const supplierA = await prisma.supplier.create({
      data: { code: "SUP-A", name: "Supplier A" },
    });
    const supplierB = await prisma.supplier.create({
      data: { code: "SUP-B", name: "Supplier B" },
    });
    const team = await prisma.team.create({
      data: {
        code: "TEAM-A",
        name: "Crew A",
        supplierId: supplierA.id,
        leadName: "Lead",
        baseCity: "Milano",
        province: "MI",
        region: "Lombardia",
        macroArea: "NORD",
        color: "#336699",
      },
    });
    const project = await createProject("P1-SUPPLIER", supplierA.id);
    await prisma.project.update({
      where: { id: project.id },
      data: { assignedTeamId: team.id },
    });
    await prisma.planningAssignment.create({
      data: {
        projectId: project.id,
        teamId: team.id,
        startDate: new Date("2026-12-17T00:00:00.000Z"),
        endDate: new Date("2026-12-18T00:00:00.000Z"),
        status: "ATTIVA",
      },
    });
    const preplanning = await prisma.preplanning.create({
      data: {
        projectId: project.id,
        supplierId: supplierA.id,
        teamId: team.id,
        startDate: new Date("2026-12-17T00:00:00.000Z"),
        endDate: new Date("2026-12-18T00:00:00.000Z"),
        status: "PREPLANNED",
      },
    });

    const base = {
      id: project.id,
      code: project.code,
      title: project.title,
      customerName: project.customerName,
      siteAddress: project.siteAddress,
      city: project.city,
      province: project.province,
      region: project.region,
      macroArea: project.macroArea,
      supplierId: supplierA.id,
    };
    const winner = await asUser(planner, () =>
      updateProjectAction(null, projectForm(base, { title: "Supplier kept", version: 1 })),
    );
    const loser = await asUser(operations, () =>
      updateProjectAction(
        null,
        projectForm(base, {
          title: "Supplier switched",
          version: 1,
          supplierId: supplierB.id,
        }),
      ),
    );

    expect(winner.ok).toBe(true);
    expect(loser).toMatchObject({ ok: false, code: "CONFLITTO_MODIFICHE" });
    const stored = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(stored.title).toBe("Supplier kept");
    expect(stored.supplierId).toBe(supplierA.id);
    expect(stored.assignedTeamId).toBe(team.id);
    expect(stored.version).toBe(2);
    const assignment = await prisma.planningAssignment.findFirstOrThrow({
      where: { projectId: project.id },
    });
    expect(assignment.status).toBe("ATTIVA");
    expect(assignment.supersededAt).toBeNull();
    const storedPreplanning = await prisma.preplanning.findUniqueOrThrow({
      where: { id: preplanning.id },
    });
    expect(storedPreplanning.supplierId).toBe(supplierA.id);
    expect(storedPreplanning.teamId).toBe(team.id);
    expect(
      await prisma.auditLog.count({
        where: { entityId: project.id, action: "MODIFICA_COMMESSA" },
      }),
    ).toBe(1);
  });

  it("resolves genuinely overlapping saves to one winner", async () => {
    const project = await createProject("P1-RACE");
    const base = {
      id: project.id,
      code: project.code,
      title: project.title,
      customerName: project.customerName,
      siteAddress: project.siteAddress,
      city: project.city,
      province: project.province,
      region: project.region,
      macroArea: project.macroArea,
    };
    const [resultA, resultB] = await Promise.all([
      asUser(planner, () =>
        updateProjectAction(null, projectForm(base, { title: "Race A", version: 1 })),
      ),
      asUser(operations, () =>
        updateProjectAction(null, projectForm(base, { title: "Race B", version: 1 })),
      ),
    ]);

    const results = [resultA, resultB];
    const winners = results.filter((result) => result.ok);
    const losers = results.filter((result) => !result.ok);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);
    expect(losers[0]).toMatchObject({
      code: "CONFLITTO_MODIFICHE",
      message: CONFLICT,
    });

    const stored = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    const winnerTitle = resultA.ok ? "Race A" : "Race B";
    expect(stored.title).toBe(winnerTitle);
    expect(["Race A", "Race B"]).toContain(stored.title);
    expect(stored.title).not.toBe(project.title);
    expect(stored.version).toBe(2);
    const audits = await prisma.auditLog.findMany({
      where: { entityId: project.id, action: "MODIFICA_COMMESSA" },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]?.summary).toContain(project.code);
    expect(
      await prisma.notification.count({ where: { projectId: project.id } }),
    ).toBe(0);
  });
});
