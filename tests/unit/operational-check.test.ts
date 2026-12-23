import { describe, expect, it } from "vitest";
import { evaluateOperationalCheck } from "@/lib/domain/operational-check";
import type { SchedaOperativaInput } from "@/lib/domain/scheda-operativa";

function schedaOk(): SchedaOperativaInput {
  return {
    siteAccess: "AZIENDA_TECNICI_ACCREDITATI",
    hsDocs: "DOC_APPROVATA",
    electrical: ["NESSUNA"],
    civil: ["NESSUNA"],
    otherWorks: "Nessuna",
    otherWorksNa: true,
    delivery: "GIA_CONSEGNATO",
    unloading: "CLIENTE",
    liftResponsibility: "NON_RICHIESTO",
    liftTypes: [],
  };
}

describe("evaluateOperationalCheck", () => {
  it("non elenca voci readiness classiche se scheda completa", () => {
    const result = evaluateOperationalCheck({
      scheda: schedaOk(),
      customerContacted: true,
      customerAccepted: true,
      hasOfficialDates: true,
      hasTeam: true,
      durationDays: 1,
      confirmedByCompany: true,
      planningStatus: "CONFERMATA",
      openBlockingIssues: 0,
      greenLightAlready: false,
    });
    expect(result.canGrant).toBe(true);
    expect(result.missing.some((m) => m.label.includes("Accesso al cantiere"))).toBe(
      false,
    );
  });

  it("segnala scheda incompleta e cliente", () => {
    const result = evaluateOperationalCheck({
      scheda: { ...schedaOk(), siteAccess: "" },
      customerContacted: false,
      customerAccepted: false,
      hasOfficialDates: true,
      hasTeam: true,
      durationDays: 1,
      confirmedByCompany: true,
      planningStatus: "CONFERMATA",
      openBlockingIssues: 0,
      greenLightAlready: false,
    });
    expect(result.canGrant).toBe(false);
    expect(result.missing.map((m) => m.code)).toEqual(
      expect.arrayContaining(["SCHEDA_ACCESS", "CLIENTE"]),
    );
  });
});
