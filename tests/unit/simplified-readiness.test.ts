import { describe, expect, it } from "vitest";
import {
  computeSimplifiedReadiness,
  liftingEquipmentRequired,
  parseJsonStringArray,
  toJsonStringArray,
} from "@/lib/domain/simplified-readiness";
import { asStringArray } from "@/lib/utils/json-array";
import { canBecomeGreen } from "@/lib/domain/operational-labels";
import { resolveMatrixCategory } from "@/lib/domain/matrix-category";
import { isCustomerAccepted } from "@/lib/domain/customer-communication";

describe("computeSimplifiedReadiness", () => {
  it("blocca su documentazione H&S", () => {
    expect(
      computeSimplifiedReadiness({
        accessHs: "DOCUMENTAZIONE_RICHIESTA",
        electrical: ["DA_VERIFICARE"],
        civil: ["DA_VERIFICARE"],
        liftingResponsibility: "DA_DEFINIRE",
        liftingTypes: [],
        unloadingResponsibility: "DA_DEFINIRE",
        materialStatus: "DA_VERIFICARE",
      }),
    ).toBe("BLOCKED");
  });

  it("diventa READY con campi operativi completi", () => {
    expect(
      computeSimplifiedReadiness({
        accessHs: "APPROVATO",
        electrical: ["LINEA_ALIMENTAZIONE_QUADRO", "NON_APPLICABILE"],
        civil: ["FOSSA_RAMPA", "NON_APPLICABILE"],
        liftingResponsibility: "CLIENTE",
        liftingTypes: ["PLE", "MANITOU"],
        unloadingResponsibility: "AZIENDA",
        materialStatus: "IN_SITO",
      }),
    ).toBe("READY");
  });

  it("accetta ancora codici legacy in lettura", () => {
    expect(
      computeSimplifiedReadiness({
        accessHs: "ACCESSO_HS_CONFERMATI",
        electrical: ["LINEA_ALIMENTAZIONE_QUADRO"],
        civil: ["FOSSA_RAMPA"],
        liftingResponsibility: "A_CURA_CLIENTE",
        liftingTypes: ["PLE"],
        unloadingResponsibility: "A_CURA_AZIENDA",
        materialStatus: "IN_SITO",
      }),
    ).toBe("READY");
  });

  it("resta TO_VERIFY se mezzi da definire", () => {
    expect(
      computeSimplifiedReadiness({
        accessHs: "DA_VERIFICARE",
        electrical: ["DA_VERIFICARE"],
        civil: ["DA_VERIFICARE"],
        liftingResponsibility: "DA_DEFINIRE",
        liftingTypes: [],
        unloadingResponsibility: "DA_DEFINIRE",
        materialStatus: "DA_VERIFICARE",
      }),
    ).toBe("TO_VERIFY");
  });
});

describe("liftingEquipmentRequired", () => {
  it("mostra tipologie solo se responsabilità attiva", () => {
    expect(liftingEquipmentRequired("AZIENDA")).toBe(true);
    expect(liftingEquipmentRequired("A_CURA_AZIENDA")).toBe(true);
    expect(liftingEquipmentRequired("NON_RICHIESTI")).toBe(false);
    expect(liftingEquipmentRequired("DA_DEFINIRE")).toBe(false);
  });
});

describe("canBecomeGreen", () => {
  it("richiede planner + cliente + readiness (no conferma installatore)", () => {
    expect(
      canBecomeGreen({
        plannerConfirmed: true,
        customerAccepted: true,
        readinessReady: true,
      }),
    ).toBe(true);
    expect(
      canBecomeGreen({
        plannerConfirmed: true,
        customerAccepted: true,
        readinessReady: true,
        installerAccepted: false,
      }),
    ).toBe(true);
    expect(
      canBecomeGreen({
        plannerConfirmed: true,
        customerAccepted: false,
        readinessReady: true,
      }),
    ).toBe(false);
  });
});

describe("customer communication + matrix", () => {
  it("riconosce accettazione cliente", () => {
    expect(isCustomerAccepted("ACCETTATO")).toBe(true);
    expect(isCustomerAccepted("NON_CONTATTATO")).toBe(false);
  });

  it("mappa proposta installatore in blu", () => {
    expect(
      resolveMatrixCategory({
        hasPendingInstallerProposal: true,
        isPreplanning: true,
      }),
    ).toBe("PROPOSTA");
  });

  it("mappa attesa cliente", () => {
    expect(
      resolveMatrixCategory({
        customerCommunicationStatus: "IN_ATTESA_CONFERMA",
        isPreplanning: true,
      }),
    ).toBe("ATTESA_CLIENTE");
  });

  it("prepianificazione non richiede conferma installatore", () => {
    expect(
      resolveMatrixCategory({
        isPreplanning: true,
        installerNotConfirmed: true,
      }),
    ).toBe("PREPLANNING");
    expect(
      resolveMatrixCategory({
        isPreplanning: true,
        planningStatus: "PREPIANIFICATA",
      }),
    ).toBe("PREPLANNING");
  });
});

describe("asStringArray / parseJsonStringArray", () => {
  it("accetta array Prisma Json e stringhe legacy", () => {
    expect(asStringArray(["PLE", "MANITOU"])).toEqual(["PLE", "MANITOU"]);
    expect(parseJsonStringArray('["PRESA_FORZA"]')).toEqual(["PRESA_FORZA"]);
    expect(asStringArray("[]")).toEqual([]);
    expect(asStringArray(null)).toEqual([]);
    expect(asStringArray(undefined)).toEqual([]);
    expect(asStringArray([1, "OK", null])).toEqual(["OK"]);
  });

  it("deduplica in scrittura verso Json", () => {
    expect(toJsonStringArray(["PLE", "PLE", "MANITOU"])).toEqual([
      "PLE",
      "MANITOU",
    ]);
  });
});
