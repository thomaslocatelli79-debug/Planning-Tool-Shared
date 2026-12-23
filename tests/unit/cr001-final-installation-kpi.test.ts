import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dayEnd, toDay } from "@/lib/utils/dates";

const previousDatabaseUrl = process.env.DATABASE_URL;
const dir = mkdtempSync(path.join(tmpdir(), "cr001-final-"));
process.env.DATABASE_URL = `file:${path.join(dir, "qty.db").replace(/\\/g, "/")}`;

let prisma: import("@prisma/client").PrismaClient;
let loadInstallationKpi: typeof import("@/lib/services/installation-kpi").loadInstallationKpi;
let correctInstallationQuantity: typeof import("@/lib/services/installation-quantity").correctInstallationQuantity;
let reverseInstallationQuantity: typeof import("@/lib/services/installation-quantity").reverseInstallationQuantity;

let adminId = "";
let alphaId = "";
let betaId = "";
let gammaId = "";
let completedMissingId = "";
let recordedId = "";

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
      durationDays: 2,
      technicians: 2,
      createdById: adminId,
    },
  });
}

describe("CR-001 final installation KPI service", () => {
  beforeAll(async () => {
    execSync("npx prisma migrate deploy", {
      cwd: process.cwd(),
      env: process.env,
      stdio: "pipe",
    });
    ({ prisma } = await import("@/lib/db"));
    ({ loadInstallationKpi } = await import("@/lib/services/installation-kpi"));
    ({ correctInstallationQuantity, reverseInstallationQuantity } = await import(
      "@/lib/services/installation-quantity"
    ));

    await prisma.role.create({
      data: { code: "ADMIN", label: "Administrator", description: "Administrator" },
    });
    adminId = (
      await prisma.user.create({
        data: {
          email: "admin-final@local.test",
          username: "admin-final",
          fullName: "Administrator",
          passwordHash: "not-a-login",
          role: "ADMIN",
        },
      })
    ).id;
    alphaId = (await prisma.supplier.create({ data: { code: "ALPHA-F", name: "Alpha Final" } })).id;
    betaId = (await prisma.supplier.create({ data: { code: "BETA-F", name: "Beta Final" } })).id;
    gammaId = (await prisma.supplier.create({ data: { code: "GAMMA-F", name: "Gamma Final" } })).id;
    await prisma.configOption.createMany({
      data: [
        { category: "PRODUCT_TYPE", code: "SECTIONAL_DOOR", label: "Sectional door", isActive: true },
        { category: "PRODUCT_TYPE", code: "ROLLER_DOOR", label: "Roller door", isActive: false },
      ],
    });

    const recorded = await createProject("KPI-REC", alphaId, "COMPLETATA", new Date("2026-12-10"));
    recordedId = recorded.id;
    const technical = await prisma.projectTechnicalData.create({
      data: { projectId: recorded.id, createdById: adminId },
    });
    await prisma.projectProductLine.create({
      data: {
        technicalDataId: technical.id,
        category: "SECTIONAL_DOOR",
        description: "Sectional door",
        quantity: 8,
      },
    });
    await prisma.installationQuantity.create({
      data: {
        projectId: recorded.id,
        supplierId: alphaId,
        productCode: "SECTIONAL_DOOR",
        productLabel: "Sectional door",
        quantity: 8,
        occurredAt: new Date("2026-12-10"),
        source: "COMPLETION",
        submissionKey: "kpi-rec",
        recordedById: adminId,
      },
    });
    await prisma.installationQuantity.create({
      data: {
        projectId: recorded.id,
        supplierId: alphaId,
        productCode: "ROLLER_DOOR",
        productLabel: "Roller door",
        quantity: 3,
        occurredAt: new Date("2026-12-11"),
        source: "RETURN_VISIT",
        submissionKey: "kpi-return",
        recordedById: adminId,
      },
    });

    const beta = await createProject("KPI-BETA", betaId, "COMPLETATA", new Date("2026-12-12"));
    await prisma.installationQuantity.create({
      data: {
        projectId: beta.id,
        supplierId: betaId,
        productCode: "SECTIONAL_DOOR",
        productLabel: "Sectional door",
        quantity: 5,
        occurredAt: new Date("2026-12-12"),
        source: "COMPLETION",
        submissionKey: "kpi-beta",
        recordedById: adminId,
      },
    });

    const missing = await createProject("KPI-MISS", gammaId, "COMPLETATA", new Date("2026-12-13"));
    completedMissingId = missing.id;
    const missingTech = await prisma.projectTechnicalData.create({
      data: { projectId: missing.id, createdById: adminId },
    });
    await prisma.projectProductLine.create({
      data: {
        technicalDataId: missingTech.id,
        category: "SECTIONAL_DOOR",
        description: "Sectional door",
        quantity: 4,
      },
    });

    const archived = await createProject("KPI-ARCH", alphaId, "ARCHIVIATA", new Date("2026-12-14"));
    await prisma.installationQuantity.create({
      data: {
        projectId: archived.id,
        supplierId: alphaId,
        productCode: "SECTIONAL_DOOR",
        productLabel: "Sectional door",
        quantity: 2,
        occurredAt: new Date("2026-12-14"),
        source: "COMPLETION",
        submissionKey: "kpi-arch",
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

  it("reconciles service totals with independent expected values", async () => {
    const data = await loadInstallationKpi({
      from: toDay("2026-12-01"),
      to: dayEnd("2026-12-31"),
    });
    expect(data.result.totalInstalledUnits).toBe(18);
    expect(data.result.byProduct.find((row) => row.code === "SECTIONAL_DOOR")?.quantity).toBe(15);
    expect(data.result.byProduct.find((row) => row.code === "ROLLER_DOOR")?.quantity).toBe(3);
    expect(data.result.byContractor.find((row) => row.id === alphaId)?.quantity).toBe(13);
    expect(data.result.byContractor.find((row) => row.id === betaId)?.quantity).toBe(5);
    expect(data.result.completedProjectsWithoutRecordedQuantities).toBe(1);
    expect(data.result.matrix.grandTotal).toBe(18);
  });

  it("isolates a supplier account to its own installation quantities", async () => {
    const data = await loadInstallationKpi({
      from: toDay("2026-12-01"),
      to: dayEnd("2026-12-31"),
      supplierId: betaId,
    });
    expect(data.result.totalInstalledUnits).toBe(5);
    expect(data.contractors.map((row) => row.id)).toEqual([betaId]);
    expect(data.result.byContractor.map((row) => row.id)).toEqual([betaId]);
    expect(data.result.completedProjectsWithoutRecordedQuantities).toBe(0);
  });

  it("updates totals after a correction and a reversal", async () => {
    const original = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: recordedId, productCode: "SECTIONAL_DOOR", deletedAt: null },
    });
    await correctInstallationQuantity(
      { id: original.id, quantity: 6, submissionKey: "kpi-correct" },
      { id: adminId, fullName: "Administrator", role: "ADMIN" },
    );
    let data = await loadInstallationKpi({
      from: toDay("2026-12-01"),
      to: dayEnd("2026-12-31"),
    });
    expect(data.result.totalInstalledUnits).toBe(16);

    const active = await prisma.installationQuantity.findFirstOrThrow({
      where: { projectId: recordedId, productCode: "ROLLER_DOOR", deletedAt: null },
    });
    await reverseInstallationQuantity(
      { id: active.id, note: "Wrong product" },
      { id: adminId, fullName: "Administrator", role: "ADMIN" },
    );
    data = await loadInstallationKpi({
      from: toDay("2026-12-01"),
      to: dayEnd("2026-12-31"),
    });
    expect(data.result.totalInstalledUnits).toBe(13);
    expect(data.result.byProduct.find((row) => row.code === "ROLLER_DOOR")).toBeUndefined();
  });

  it("keeps deactivated products and archived projects in the totals", async () => {
    const data = await loadInstallationKpi({
      from: toDay("2026-12-01"),
      to: dayEnd("2026-12-31"),
      productCode: "SECTIONAL_DOOR",
    });
    expect(data.result.totalInstalledUnits).toBe(13);
    expect(completedMissingId).toBeTruthy();
  });
});
