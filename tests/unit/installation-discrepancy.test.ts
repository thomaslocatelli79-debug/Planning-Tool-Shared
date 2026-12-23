import { describe, expect, it } from "vitest";
import {
  installationDiscrepancies,
  returnVisitOverages,
} from "@/lib/domain/installation-discrepancy";

describe("installation discrepancy", () => {
  it("compares each product independently and does not let one excess hide another shortage", () => {
    const discrepancies = installationDiscrepancies(
      [
        { code: "SECTIONAL_DOOR", label: "Sectional door", quantity: 20 },
        { code: "ROLLER_DOOR", label: "Roller door", quantity: 4 },
      ],
      [
        { productCode: "SECTIONAL_DOOR", quantity: 22 },
        { productCode: "ROLLER_DOOR", quantity: 2 },
      ],
    );
    expect(discrepancies).toEqual([
      {
        code: "SECTIONAL_DOOR",
        label: "Sectional door",
        planned: 20,
        installed: 22,
        remaining: 0,
        excess: 2,
      },
      {
        code: "ROLLER_DOOR",
        label: "Roller door",
        planned: 4,
        installed: 2,
        remaining: 2,
        excess: 0,
      },
    ]);
  });

  it("does not treat an unrecorded product as a submitted discrepancy", () => {
    expect(
      installationDiscrepancies(
        [{ code: "SECTIONAL_DOOR", label: "Sectional door", quantity: 20 }],
        [],
      ),
    ).toEqual([]);
  });

  it("warns only when a known previous quantity plus the additional units exceed the plan", () => {
    expect(
      returnVisitOverages(
        [{ code: "SECTIONAL_DOOR", label: "Sectional door", quantity: 20 }],
        { SECTIONAL_DOOR: 10 },
        [{ productCode: "SECTIONAL_DOOR", quantity: 12 }],
      ),
    ).toHaveLength(1);
    expect(
      returnVisitOverages(
        [{ code: "SECTIONAL_DOOR", label: "Sectional door", quantity: 20 }],
        { SECTIONAL_DOOR: null },
        [{ productCode: "SECTIONAL_DOOR", quantity: 12 }],
      ),
    ).toEqual([]);
  });
});
