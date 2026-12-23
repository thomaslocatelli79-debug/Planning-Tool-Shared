import { describe, expect, it } from "vitest";
import { computeInstallationKpi } from "@/lib/domain/installation-kpi";
import { dayEnd, toDay } from "@/lib/utils/dates";

const from = toDay("2026-12-01");
const to = dayEnd("2026-12-31");

const records = [
  {
    projectId: "p1",
    supplierId: "alpha",
    supplierName: "Alpha",
    productCode: "SECTIONAL_DOOR",
    productLabel: "Sectional door",
    quantity: 8,
    occurredAt: "2026-12-10",
    deletedAt: null,
  },
  {
    projectId: "p1",
    supplierId: "alpha",
    supplierName: "Alpha",
    productCode: "SECTIONAL_DOOR",
    productLabel: "Sectional door",
    quantity: 2,
    occurredAt: "2026-12-12",
    deletedAt: null,
  },
  {
    projectId: "p2",
    supplierId: "beta",
    supplierName: "Beta",
    productCode: "ROLLER_DOOR",
    productLabel: "Roller door",
    quantity: 5,
    occurredAt: "2026-12-15",
    deletedAt: null,
  },
  {
    projectId: "p3",
    supplierId: "alpha",
    supplierName: "Alpha",
    productCode: "SECTIONAL_DOOR",
    productLabel: "Sectional door",
    quantity: 6,
    occurredAt: "2026-12-16",
    deletedAt: null,
  },
  {
    projectId: "p3",
    supplierId: "alpha",
    supplierName: "Alpha",
    productCode: "SECTIONAL_DOOR",
    productLabel: "Sectional door",
    quantity: 8,
    occurredAt: "2026-12-16",
    deletedAt: "2026-12-17",
  },
  {
    projectId: "p4",
    supplierId: "alpha",
    supplierName: "Alpha",
    productCode: "DOCK_LEVELLER",
    productLabel: "Dock leveller",
    quantity: 0,
    occurredAt: "2026-12-18",
    deletedAt: null,
  },
  {
    projectId: "p5",
    supplierId: "beta",
    supplierName: "Beta",
    productCode: "SECTIONAL_DOOR",
    productLabel: "Sectional door",
    quantity: 4,
    occurredAt: "2026-11-20",
    deletedAt: null,
  },
];

describe("installation KPI aggregation", () => {
  it("reconciles independent expected totals for products, contractors and missing records", () => {
    const result = computeInstallationKpi({
      records,
      completedProjects: [
        { id: "p1", actualEnd: "2026-12-12", plannedProductCount: 1, hasActiveInstallationRecord: true },
        { id: "p6", actualEnd: "2026-12-20", plannedProductCount: 2, hasActiveInstallationRecord: false },
        { id: "p5", actualEnd: "2026-12-21", plannedProductCount: 1, hasActiveInstallationRecord: true },
        { id: "p7", actualEnd: "2026-11-02", plannedProductCount: 1, hasActiveInstallationRecord: false },
      ],
      filters: { from, to },
    });

    expect(result.totalInstalledUnits).toBe(21);
    expect(result.installedProductTypes).toBe(2);
    expect(result.installationContractors).toBe(2);
    expect(result.projectsWithRecordedInstallations).toBe(4);
    expect(result.completedProjectsWithoutRecordedQuantities).toBe(1);
    expect(result.byProduct).toEqual([
      { code: "SECTIONAL_DOOR", label: "Sectional door", quantity: 16 },
      { code: "ROLLER_DOOR", label: "Roller door", quantity: 5 },
      { code: "DOCK_LEVELLER", label: "Dock leveller", quantity: 0 },
    ]);
    expect(result.byContractor).toEqual([
      { id: "alpha", name: "Alpha", quantity: 16 },
      { id: "beta", name: "Beta", quantity: 5 },
    ]);
    expect(result.matrix.grandTotal).toBe(21);
    expect(result.matrix.columnTotals.SECTIONAL_DOOR).toBe(16);
    expect(result.matrix.rows[0]?.total).toBe(16);
  });

  it("applies contractor and product filters without counting reversed rows", () => {
    const result = computeInstallationKpi({
      records,
      completedProjects: [],
      filters: { from, to, supplierId: "alpha", productCode: "SECTIONAL_DOOR" },
    });
    expect(result.totalInstalledUnits).toBe(16);
    expect(result.byContractor).toHaveLength(1);
    expect(result.byProduct).toHaveLength(1);
  });

  it("returns an empty state when the period has no active records", () => {
    const result = computeInstallationKpi({
      records,
      completedProjects: [],
      filters: { from: toDay("2026-10-01"), to: dayEnd("2026-10-31") },
    });
    expect(result.totalInstalledUnits).toBe(0);
    expect(result.byProduct).toEqual([]);
    expect(result.byContractor).toEqual([]);
    expect(result.matrix.rows).toEqual([]);
  });

  it("does not treat a completed project as missing merely because its records fall outside the period", () => {
    const result = computeInstallationKpi({
      records,
      completedProjects: [
        { id: "p5", actualEnd: "2026-12-21", plannedProductCount: 1, hasActiveInstallationRecord: true },
      ],
      filters: { from, to },
    });
    expect(result.completedProjectsWithoutRecordedQuantities).toBe(0);
  });
});
