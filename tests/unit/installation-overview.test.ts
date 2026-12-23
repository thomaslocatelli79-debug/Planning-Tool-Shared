import { describe, expect, it } from "vitest";
import { buildInstallationOverview } from "@/lib/domain/installation-overview";

describe("installation overview", () => {
  it("keeps planned and installed quantities separate and treats missing records as not recorded", () => {
    const overview = buildInstallationOverview({
      planned: [
        { code: "SECTIONAL_DOOR", label: "Sectional door", quantity: 8 },
        { code: "ROLLER_DOOR", label: "Roller door", quantity: 4 },
      ],
      records: [],
      completed: true,
    });
    expect(overview.plannedUnits).toBe(12);
    expect(overview.recordedUnits).toBeNull();
    expect(overview.completedWithoutRecords).toBe(true);
    expect(overview.rows[0]?.installed).toBeNull();
    expect(overview.rows[1]?.installed).toBeNull();
    expect(overview.rows[0]?.remaining).toBeNull();
    expect(overview.remainingUnits).toBeNull();
  });

  it("shows an explicit zero and preserves installed products without a current plan", () => {
    const overview = buildInstallationOverview({
      planned: [{ code: "SECTIONAL_DOOR", label: "Sectional door", quantity: 8 }],
      records: [
        {
          productCode: "SECTIONAL_DOOR",
          productLabel: "Sectional door",
          quantity: 0,
          supplierName: "Alpha",
          deletedAt: null,
        },
        {
          productCode: "FIRE_CURTAIN",
          productLabel: "Fire curtain",
          quantity: 2,
          supplierName: "Alpha",
          deletedAt: null,
        },
        {
          productCode: "SECTIONAL_DOOR",
          productLabel: "Sectional door",
          quantity: 8,
          supplierName: "Alpha",
          deletedAt: new Date(),
        },
      ],
      completed: true,
    });
    expect(overview.rows.find((row) => row.code === "SECTIONAL_DOOR")?.installed).toBe(0);
    expect(overview.rows.find((row) => row.code === "SECTIONAL_DOOR")?.remaining).toBe(8);
    expect(overview.rows.find((row) => row.code === "FIRE_CURTAIN")?.planned).toBeNull();
    expect(overview.rows.find((row) => row.code === "FIRE_CURTAIN")?.installed).toBe(2);
    expect(overview.recordedUnits).toBe(2);
    expect(overview.completedWithoutRecords).toBe(false);
  });

  it("shows remaining zero and progress above 100 percent when recorded units exceed the plan", () => {
    const overview = buildInstallationOverview({
      planned: [{ code: "SECTIONAL_DOOR", label: "Sectional door", quantity: 8 }],
      records: [
        {
          productCode: "SECTIONAL_DOOR",
          productLabel: "Sectional door",
          quantity: 10,
          supplierName: "Alpha",
          deletedAt: null,
        },
      ],
      completed: false,
    });
    expect(overview.overInstalled).toBe(true);
    expect(overview.progressPercent).toBe(125);
    expect(overview.recordedUnits).toBe(10);
    expect(overview.remainingUnits).toBe(0);
    expect(overview.excessUnits).toBe(2);
    expect(overview.rows[0]?.remaining).toBe(0);
  });

  it("does not divide by zero when the planned quantity is missing or zero", () => {
    const overview = buildInstallationOverview({
      planned: [{ code: "SECTIONAL_DOOR", label: "Sectional door", quantity: 0 }],
      records: [
        {
          productCode: "SECTIONAL_DOOR",
          productLabel: "Sectional door",
          quantity: 2,
          supplierName: "Alpha",
          deletedAt: null,
        },
      ],
      completed: false,
    });
    expect(overview.rows[0]?.progressPercent).toBeNull();
    expect(overview.progressPercent).toBeNull();
  });
});
