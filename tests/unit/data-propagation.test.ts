import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import {
  isCustomerOkForConvert,
  resolveCompanyApplyPlanOutcome,
} from "@/lib/domain/operational-labels";
import { toActionResult } from "@/lib/errors";
import { REFRESH_PROJECT_PAGE_PATHS } from "@/lib/services/project-access";
import { resolvePersistedReadinessPercent } from "@/lib/services/project-context";

describe("DP-01 company plan finalize (no installer gate)", () => {
  it("company confirm alone → CONFERMATA", () => {
    const out = resolveCompanyApplyPlanOutcome({
      confirmedByCompany: true,
      currentStatus: "PRECONFERMATA",
      greenLight: false,
    });
    expect(out.planningStatus).toBe("CONFERMATA");
    expect(out.status).toBe("CONFERMATA");
    expect(out.setConfirmedAt).toBe(true);
  });

  it("without company confirm stays preconfermata", () => {
    const out = resolveCompanyApplyPlanOutcome({
      confirmedByCompany: false,
      currentStatus: "DA_COMPLETARE",
      greenLight: false,
    });
    expect(out.planningStatus).toBe("IN_CONTROPROPOSTA");
    expect(out.status).toBe("PRECONFERMATA");
    expect(out.setConfirmedAt).toBe(false);
  });
});

describe("DP-04 readiness percent prefers scheda", () => {
  it("uses scheda percent when scheda has progress", () => {
    expect(
      resolvePersistedReadinessPercent({
        checklistPercent: 88,
        schedaPercent: 100,
        schedaComplete: true,
        simplifiedReady: true,
      }),
    ).toBe(100);
  });

  it("falls back to checklist when scheda empty", () => {
    expect(
      resolvePersistedReadinessPercent({
        checklistPercent: 50,
        schedaPercent: 0,
        schedaComplete: false,
        simplifiedReady: false,
      }),
    ).toBe(50);
  });
});

describe("DP-06 convert customer gate", () => {
  it("accepts ACCETTATO without legacy flag", () => {
    expect(
      isCustomerOkForConvert({
        customerCommunicationStatus: "ACCETTATO",
        customerContacted: false,
      }),
    ).toBe(true);
  });

  it("accepts explicit confirm flag", () => {
    expect(
      isCustomerOkForConvert({
        customerCommunicationStatus: "NON_CONTATTATO",
        confirmCustomerFlag: "1",
      }),
    ).toBe(true);
  });

  it("rejects non-contacted without flag", () => {
    expect(
      isCustomerOkForConvert({
        customerCommunicationStatus: "NON_CONTATTATO",
        customerContacted: false,
      }),
    ).toBe(false);
  });
});

describe("DP-08 Zod Too small / Invalid option", () => {
  it("humanizes Too small", () => {
    const action = toActionResult(
      new ZodError([
        {
          code: "custom",
          path: ["electrical"],
          message: "Too small: expected array to have >=1 items",
        },
      ]),
    );
    expect(action.ok).toBe(false);
    if (!action.ok) {
      expect(action.message).not.toMatch(/Too small/i);
      expect(action.message).toMatch(/at least one option/i);
    }
  });

  it("humanizes Invalid option", () => {
    const action = toActionResult(
      new ZodError([
        {
          code: "custom",
          path: ["siteAccess"],
          message: "Invalid option: expected one of \"A\"|\"B\"",
        },
      ]),
    );
    expect(action.ok).toBe(false);
    if (!action.ok) {
      expect(action.message).not.toMatch(/Invalid option/i);
      expect(action.message).toMatch(/not valid/i);
    }
  });
});

describe("DP-02 refresh paths include planning", () => {
  it("refreshProjectPages includes planning and da-fare", () => {
    expect(REFRESH_PROJECT_PAGE_PATHS).toContain("/planning");
    expect(REFRESH_PROJECT_PAGE_PATHS).toContain("/da-fare");
    expect(REFRESH_PROJECT_PAGE_PATHS).toContain("/notifiche");
  });
});
