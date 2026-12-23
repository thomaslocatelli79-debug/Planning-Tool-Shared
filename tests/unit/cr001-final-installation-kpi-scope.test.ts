import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dayEnd, toDay } from "@/lib/utils/dates";

const previousDatabaseUrl = process.env.DATABASE_URL;
const dir = mkdtempSync(path.join(tmpdir(), "cr001-scope-"));
process.env.DATABASE_URL = `file:${path.join(dir, "qty.db").replace(/\\/g, "/")}`;

let prisma: import("@prisma/client").PrismaClient;
let loadInstallationKpi: typeof import("@/lib/services/installation-kpi").loadInstallationKpi;

let adminId = "";
let alphaId = "";
let retiredId = "";

async function createProject(code: string, supplierId: string, status: string, actualEnd: Date | null) {
  return prisma.project.create({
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
      status,
      planningStatus: status === "COMPLETATA" ? "COMPLETATA" : "CONFERMATA",
      actualEnd,
      durationDays: 1,
      technicians: 2,
      createdById: adminId,
    },
  });
}

describe("CR-001 installed-product KPI scope", () => {
  beforeAll(async () => {
    execSync("npx prisma migrate deploy", {
      cwd: process.cwd(),
      env: process.env,
      stdio: "pipe",
    });
    ({ prisma } = await import("@/lib/db"));
    ({ loadInstallationKpi } = await import("@/lib/services/installation-kpi"));

    await prisma.role.create({
      data: { code: "ADMIN", label: "Administrator", description: "Administrator" },
    });
    adminId = (
      await prisma.user.create({
        data: {
          email: "admin-scope@local.test",
          username: "admin-scope",
          fullName: "Administrator",
          passwordHash: "not-a-login",
          role: "ADMIN",
        },
      })
    ).id;
    alphaId = (await prisma.supplier.create({ data: { code: "ALPHA-S", name: "Alpha Scope" } })).id;
    retiredId = (
      await prisma.supplier.create({
        data: { code: "RETIRED-S", name: "Retired Scope", deletedAt: new Date("2026-12-18") },
      })
    ).id;
    await prisma.configOption.create({
      data: { category: "PRODUCT_TYPE", code: "SECTIONAL_DOOR", label: "Sectional door", isActive: true },
    });

    const crewA = await prisma.team.create({
      data: {
        code: "ALPHA-S1",
        name: "Alpha Crew 1",
        supplierId: alphaId,
        leadName: "Lead A",
        baseCity: "Milano",
        province: "MI",
        region: "Lombardia",
        macroArea: "NORD",
        color: "#0055aa",
      },
    });
    const crewB = await prisma.team.create({
      data: {
        code: "ALPHA-S2",
        name: "Alpha Crew 2",
        supplierId: alphaId,
        leadName: "Lead B",
        baseCity: "Milano",
        province: "MI",
        region: "Lombardia",
        macroArea: "NORD",
        color: "#00aa55",
      },
    });

    const first = await createProject("SCOPE-START", alphaId, "COMPLETATA", new Date("2026-12-01T12:00:00"));
    await prisma.planningAssignment.create({
      data: {
        projectId: first.id,
        teamId: crewA.id,
        startDate: new Date("2026-12-01"),
        endDate: new Date("2026-12-01"),
        status: "SUPERATA",
      },
    });
    await prisma.installationQuantity.create({
      data: {
        projectId: first.id,
        supplierId: alphaId,
        productCode: "SECTIONAL_DOOR",
        productLabel: "Sectional door",
        quantity: 4,
        occurredAt: toDay("2026-12-01"),
        source: "COMPLETION",
        submissionKey: "scope-start",
        recordedById: adminId,
      },
    });

    const last = await createProject("SCOPE-END", alphaId, "COMPLETATA", new Date("2026-12-31T12:00:00"));
    await prisma.planningAssignment.create({
      data: {
        projectId: last.id,
        teamId: crewB.id,
        startDate: new Date("2026-12-31"),
        endDate: new Date("2026-12-31"),
        status: "SUPERATA",
      },
    });
    await prisma.installationQuantity.create({
      data: {
        projectId: last.id,
        supplierId: alphaId,
        productCode: "SECTIONAL_DOOR",
        productLabel: "Sectional door",
        quantity: 6,
        occurredAt: dayEnd("2026-12-31"),
        source: "COMPLETION",
        submissionKey: "scope-end",
        recordedById: adminId,
      },
    });

    const outside = await createProject("SCOPE-OUT", alphaId, "COMPLETATA", new Date("2026-11-30T12:00:00"));
    await prisma.installationQuantity.create({
      data: {
        projectId: outside.id,
        supplierId: alphaId,
        productCode: "SECTIONAL_DOOR",
        productLabel: "Sectional door",
        quantity: 9,
        occurredAt: dayEnd("2026-11-30"),
        source: "COMPLETION",
        submissionKey: "scope-out",
        recordedById: adminId,
      },
    });

    const retired = await createProject("SCOPE-RET", retiredId, "COMPLETATA", new Date("2026-12-15T12:00:00"));
    await prisma.installationQuantity.create({
      data: {
        projectId: retired.id,
        supplierId: retiredId,
        productCode: "SECTIONAL_DOOR",
        productLabel: "Sectional door",
        quantity: 3,
        occurredAt: new Date("2026-12-15T12:00:00"),
        source: "COMPLETION",
        submissionKey: "scope-ret",
        recordedById: adminId,
      },
    });

    const zero = await createProject("SCOPE-ZERO", alphaId, "COMPLETATA", new Date("2026-12-16T12:00:00"));
    await prisma.installationQuantity.create({
      data: {
        projectId: zero.id,
        supplierId: alphaId,
        productCode: "SECTIONAL_DOOR",
        productLabel: "Sectional door",
        quantity: 0,
        occurredAt: new Date("2026-12-16T12:00:00"),
        source: "COMPLETION",
        submissionKey: "scope-zero",
        recordedById: adminId,
      },
    });
  }, 120_000);

  afterAll(async () => {
    await prisma.$disconnect();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    await rm(dir, { recursive: true, force: true });
  });

  it("includes inclusive period boundaries and excludes the previous day", async () => {
    const data = await loadInstallationKpi({
      from: toDay("2026-12-01"),
      to: dayEnd("2026-12-31"),
    });
    expect(data.result.totalInstalledUnits).toBe(13);
    expect(data.result.byProduct.find((row) => row.code === "SECTIONAL_DOOR")?.quantity).toBe(13);
  });

  it("aggregates multiple crews of the same contractor without multiplying quantities", async () => {
    const data = await loadInstallationKpi({
      from: toDay("2026-12-01"),
      to: dayEnd("2026-12-31"),
      supplierId: alphaId,
    });
    expect(data.result.totalInstalledUnits).toBe(10);
    expect(data.result.byContractor).toEqual([{ id: alphaId, name: "Alpha Scope", quantity: 10 }]);
    expect(data.result.installationContractors).toBe(1);
  });

  it("keeps quantities from a deactivated supplier in unrestricted totals", async () => {
    const data = await loadInstallationKpi({
      from: toDay("2026-12-01"),
      to: dayEnd("2026-12-31"),
    });
    expect(data.result.byContractor.find((row) => row.id === retiredId)?.quantity).toBe(3);
    expect(data.contractors.map((row) => row.id)).not.toContain(retiredId);
  });

  it("counts an explicit zero as a recorded installation without adding units", async () => {
    const data = await loadInstallationKpi({
      from: toDay("2026-12-16"),
      to: dayEnd("2026-12-16"),
    });
    expect(data.result.totalInstalledUnits).toBe(0);
    expect(data.result.projectsWithRecordedInstallations).toBe(1);
    expect(data.result.installedProductTypes).toBe(0);
  });

  it("survives a database reconnect with the same active totals", async () => {
    await prisma.$disconnect();
    ({ prisma } = await import("@/lib/db"));
    const data = await loadInstallationKpi({
      from: toDay("2026-12-01"),
      to: dayEnd("2026-12-31"),
    });
    expect(data.result.totalInstalledUnits).toBe(13);
    expect(data.result.matrix.grandTotal).toBe(13);
  });
});
