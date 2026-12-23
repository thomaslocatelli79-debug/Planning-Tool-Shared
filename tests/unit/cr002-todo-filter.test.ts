import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ScopedUser } from "@/lib/domain/permissions";

const dbDir = mkdtempSync(path.join(tmpdir(), "cr002-todo-"));
const dbFile = path.join(dbDir, "cr002.db");
const previousDatabaseUrl = process.env.DATABASE_URL;
process.env.DATABASE_URL = `file:${dbFile.replace(/\\/g, "/")}`;

type InboxModule = typeof import("@/lib/services/inbox");
let inbox: InboxModule;
let prisma: import("@prisma/client").PrismaClient;

const soon = new Date();
soon.setDate(soon.getDate() + 3);
soon.setHours(12, 0, 0, 0);

const plannerA: ScopedUser = { id: "planner-a", role: "PLANNER", supplierId: null };
const plannerB: ScopedUser = { id: "planner-b", role: "PLANNER", supplierId: null };
const plannerC: ScopedUser = { id: "planner-c", role: "PLANNER", supplierId: null };
const installer: ScopedUser = {
  id: "installer-1",
  role: "INSTALLATORE",
  supplierId: "supplier-1",
};

function keys(items: Array<{ type: string; projectCode?: string }>): string[] {
  return items.map((item) => `${item.type}|${item.projectCode}`);
}

function countsMatch(result: { items: Array<{ type: string }>; counts: Record<string, number> }) {
  const expected: Record<string, number> = {};
  for (const item of result.items) {
    expected[item.type] = (expected[item.type] ?? 0) + 1;
  }
  expect(result.counts).toEqual(expected);
  expect(Object.values(result.counts).reduce((sum, count) => sum + count, 0)).toBe(
    result.items.length,
  );
}

beforeAll(async () => {
  execSync("npx prisma migrate deploy", {
    cwd: path.resolve(__dirname, "../.."),
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
    stdio: "pipe",
  });
  inbox = await import("@/lib/services/inbox");
  prisma = (await import("@/lib/db")).prisma;

  await prisma.role.createMany({
    data: [
      { code: "PLANNER", label: "Planner", description: "Planner" },
      { code: "INSTALLATORE", label: "Installer", description: "Installer" },
    ],
  });
  await prisma.supplier.createMany({
    data: [
      { id: "supplier-1", code: "S1", name: "Supplier One" },
      { id: "supplier-2", code: "S2", name: "Supplier Two" },
    ],
  });
  await prisma.user.createMany({
    data: [
      {
        id: "planner-a",
        email: "a@local.test",
        username: "planner-a",
        fullName: "Planner A",
        passwordHash: "not-a-login",
        role: "PLANNER",
      },
      {
        id: "planner-b",
        email: "b@local.test",
        username: "planner-b",
        fullName: "Planner B",
        passwordHash: "not-a-login",
        role: "PLANNER",
      },
      {
        id: "planner-c",
        email: "c@local.test",
        username: "planner-c",
        fullName: "Planner C",
        passwordHash: "not-a-login",
        role: "PLANNER",
      },
      {
        id: "installer-1",
        email: "inst@local.test",
        username: "installer-1",
        fullName: "Installer",
        passwordHash: "not-a-login",
        role: "INSTALLATORE",
        supplierId: "supplier-1",
      },
    ],
  });
  await prisma.team.create({
    data: {
      id: "team-1",
      code: "SQ-T",
      name: "Test crew",
      supplierId: "supplier-1",
      leadName: "Lead",
      baseCity: "Milano",
      province: "MI",
      region: "Lombardia",
      macroArea: "NORD",
      color: "#334455",
    },
  });

  const project = (
    code: string,
    data: Record<string, string | number | boolean | Date | null>,
  ) =>
    prisma.project.create({
      data: {
        code,
        title: code,
        customerName: "Customer",
        siteAddress: "Via Roma 1",
        city: "Milano",
        province: "MI",
        region: "Lombardia",
        macroArea: "NORD",
        customerCommunicationStatus: "CONTATTATO",
        simplifiedReadinessResult: "READY",
        planningStatus: "NON_PIANIFICATA",
        plannedStart: soon,
        ...data,
      },
    });

  await project("A-CONTACT", {
    plannerId: "planner-a",
    customerCommunicationStatus: "NON_CONTATTATO",
  });
  await project("B-CONTACT", {
    plannerId: "planner-b",
    customerCommunicationStatus: "NON_CONTATTATO",
  });
  await project("U-CONTACT", {
    plannerId: null,
    customerCommunicationStatus: "NON_CONTATTATO",
  });
  await project("A-READY", {
    plannerId: "planner-a",
    simplifiedReadinessResult: "TO_VERIFY",
    assignedTeamId: "team-1",
  });
  await project("A-CONFLICT", {
    plannerId: "planner-a",
    blockingCount: 2,
    assignedTeamId: "team-1",
  });
  await project("A-ISSUE", { plannerId: "planner-a", assignedTeamId: "team-1" });
  await project("A-RETURN", {
    plannerId: "planner-a",
    supplierId: "supplier-1",
    assignedTeamId: "team-1",
  });
  await project("A-GL", {
    plannerId: "planner-a",
    planningStatus: "CONFERMATA",
    greenLight: false,
    assignedTeamId: "team-1",
  });
  await project("A-PRE", {
    plannerId: "planner-a",
    isPreplanning: true,
    planningStatus: "PREPIANIFICATA",
  });
  await project("U-PRE", {
    plannerId: null,
    isPreplanning: true,
    planningStatus: "PREPIANIFICATA",
  });
  await project("A-PROP", { plannerId: "planner-a", assignedTeamId: "team-1" });
  await project("B-CTR", { plannerId: "planner-b", assignedTeamId: "team-1" });
  await project("U-PROP", { plannerId: null, assignedTeamId: "team-1" });
  await project("S2-HIDDEN", {
    plannerId: "planner-a",
    supplierId: "supplier-2",
    customerCommunicationStatus: "NON_CONTATTATO",
  });
  await project("S1-CREW", {
    plannerId: "installer-1",
    supplierId: "supplier-1",
    isPreplanning: true,
    planningStatus: "PREPIANIFICATA",
  });

  const byCode = new Map(
    (await prisma.project.findMany({ select: { id: true, code: true } })).map((row) => [
      row.code,
      row.id,
    ]),
  );
  const id = (code: string) => byCode.get(code)!;

  await prisma.issue.create({
    data: {
      projectId: id("A-ISSUE"),
      category: "ALTRO",
      description: "Open snag on planner A",
      severity: "MEDIA",
      status: "APERTO",
    },
  });
  await prisma.returnVisit.create({
    data: {
      projectId: id("A-RETURN"),
      supplierId: "supplier-1",
      reason: "Finish the remaining units",
      status: "DA_PIANIFICARE",
      type: "RITORNO",
    },
  });
  await prisma.preplanning.createMany({
    data: [
      {
        projectId: id("A-PRE"),
        supplierId: "supplier-1",
        startDate: soon,
        endDate: soon,
        status: "PREPLANNED",
      },
      {
        projectId: id("U-PRE"),
        supplierId: "supplier-1",
        startDate: soon,
        endDate: soon,
        status: "PREPLANNED",
      },
    ],
  });
  await prisma.planningProposal.createMany({
    data: [
      {
        projectId: id("A-PROP"),
        startDate: soon,
        endDate: soon,
        kind: "PROPOSTA",
        status: "IN_ATTESA",
      },
      {
        projectId: id("B-CTR"),
        startDate: soon,
        endDate: soon,
        kind: "CONTROPROPOSTA",
        status: "IN_ATTESA",
      },
      {
        projectId: id("U-PROP"),
        startDate: soon,
        endDate: soon,
        kind: "PROPOSTA",
        status: "IN_ATTESA",
      },
      {
        projectId: id("S1-CREW"),
        startDate: soon,
        endDate: soon,
        kind: "PROPOSTA",
        status: "IN_ATTESA",
      },
    ],
  });
}, 120_000);

afterAll(async () => {
  await prisma?.$disconnect();
  if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = previousDatabaseUrl;
});

describe("CR-002 to-do personal filter", () => {
  it("treats every scope other than mine as the full list", () => {
    expect(inbox.parseInboxScope(undefined)).toBe("all");
    expect(inbox.parseInboxScope("all")).toBe("all");
    expect(inbox.parseInboxScope("mine")).toBe("mine");
    expect(inbox.parseInboxScope("other")).toBe("all");
  });

  it("keeps shared, unassigned and operations tasks in All and out of My", async () => {
    const all = await inbox.loadOperationalInbox(plannerA);
    const mine = await inbox.loadOperationalInbox(plannerA, "mine");
    const allKeys = keys(all.items);
    const mineKeys = keys(mine.items);

    countsMatch(all);
    countsMatch(mine);
    expect(allKeys).toEqual(expect.arrayContaining([
      "CLIENTE|A-CONTACT",
      "CLIENTE|B-CONTACT",
      "CLIENTE|U-CONTACT",
      "READINESS|A-READY",
      "CONFLITTO|A-CONFLICT",
      "PROBLEMA|A-ISSUE",
      "RITORNO|A-RETURN",
      "GREEN_LIGHT|A-GL",
      "PREPLANNING|A-PROP",
      "RICHIESTA_MODIFICA|B-CTR",
      "PREPLANNING|U-PROP",
      "CLIENTE|S2-HIDDEN",
    ]));
    expect(mineKeys).toEqual(expect.arrayContaining([
      "CLIENTE|A-CONTACT",
      "RITORNO|A-RETURN",
      "GREEN_LIGHT|A-GL",
      "PREPLANNING|A-PROP",
    ]));
    for (const excluded of [
      "CLIENTE|B-CONTACT",
      "CLIENTE|U-CONTACT",
      "READINESS|A-READY",
      "CONFLITTO|A-CONFLICT",
      "PROBLEMA|A-ISSUE",
      "RICHIESTA_MODIFICA|B-CTR",
      "PREPLANNING|U-PROP",
      "PREPLANNING|U-PRE",
      "SQUADRA|U-PRE",
    ]) {
      expect(allKeys).toContain(excluded);
      expect(mineKeys).not.toContain(excluded);
    }
    expect(mine.items.every((item) => item.ownerLabel === "Planner")).toBe(true);
    expect(mine.items.every((item) => item.href.startsWith("/planning?progetto="))).toBe(true);

    let cursor = 0;
    for (const id of all.items.map((item) => item.id)) {
      if (id === mine.items[cursor]?.id) cursor += 1;
    }
    expect(cursor).toBe(mine.items.length);
  });

  it("gives planner B a different personal list and leaves planner C empty", async () => {
    const mineB = await inbox.loadOperationalInbox(plannerB, "mine");
    const mineC = await inbox.loadOperationalInbox(plannerC, "mine");
    const allC = await inbox.loadOperationalInbox(plannerC);
    countsMatch(mineB);
    countsMatch(mineC);
    const mineBKeys = keys(mineB.items);
    expect(mineBKeys).toEqual(expect.arrayContaining([
      "CLIENTE|B-CONTACT",
      "RICHIESTA_MODIFICA|B-CTR",
    ]));
    expect(mineBKeys).not.toContain("CLIENTE|A-CONTACT");
    expect(mineBKeys).not.toContain("CLIENTE|U-CONTACT");
    expect(mineC.items).toEqual([]);
    expect(mineC.counts).toEqual({});
    expect(allC.items.length).toBeGreaterThan(0);
  });

  it("does not let the filter cross a supplier boundary or rewrite task data", async () => {
    const before = await prisma.project.findMany({
      select: { id: true, plannerId: true, version: true, updatedAt: true, status: true },
      orderBy: { id: "asc" },
    });
    const issueCount = await prisma.issue.count();

    const installerAll = await inbox.loadOperationalInbox(installer);
    const installerMine = await inbox.loadOperationalInbox(installer, "mine");
    countsMatch(installerAll);
    countsMatch(installerMine);

    const allKeys = keys(installerAll.items);
    expect(allKeys.join(" ")).not.toContain("S2-HIDDEN");
    expect(allKeys).toContain("RITORNO|A-RETURN");
    expect(allKeys).toContain("SQUADRA|S1-CREW");
    expect(allKeys).toContain("CONSULTA|S1-CREW");
    expect(keys(installerMine.items)).toEqual([]);

    const after = await prisma.project.findMany({
      select: { id: true, plannerId: true, version: true, updatedAt: true, status: true },
      orderBy: { id: "asc" },
    });
    expect(after).toEqual(before);
    expect(await prisma.issue.count()).toBe(issueCount);
  });
});
