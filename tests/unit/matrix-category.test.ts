import { describe, expect, it } from "vitest";
import {
  mapPreplanningToProjectStatus,
  resolveMatrixCategory,
} from "@/lib/domain/matrix-category";

describe("resolveMatrixCategory", () => {
  it("mappa preplanning in giallo operativo", () => {
    expect(
      resolveMatrixCategory({
        isPreplanning: true,
        planningStatus: "PREPIANIFICATA",
      }),
    ).toBe("PREPLANNING");
  });

  it("mappa conferma storica senza esporre Green Light", () => {
    expect(
      resolveMatrixCategory({
        greenLight: true,
        planningStatus: "CONFERMATA",
        projectStatus: "GREEN_LIGHT",
      }),
    ).toBe("CONFERMATO");
    expect(
      resolveMatrixCategory({
        planningStatus: "CONFERMATA",
        projectStatus: "CONFERMATA",
        simplifiedReadinessResult: "READY",
      }),
    ).toBe("CONFERMATO");
  });

  it("mappa ritorno e snag in rosso", () => {
    expect(resolveMatrixCategory({ returnType: "RITORNO" })).toBe("RITORNO");
    expect(resolveMatrixCategory({ returnType: "SNAG" })).toBe("SNAG");
  });

  it("mappa proposta in blu e readiness incompleta in da verificare", () => {
    expect(
      resolveMatrixCategory({
        planningStatus: "IN_PROPOSTA",
        projectStatus: "PROPOSTA",
      }),
    ).toBe("PROPOSTA");
    expect(
      resolveMatrixCategory({
        blockingCount: 2,
        planningStatus: "CONFERMATA",
        simplifiedReadinessResult: "READY",
      }),
    ).toBe("DA_VERIFICARE");
  });

  it("DA_RICONFERMARE è In attesa cliente", () => {
    expect(
      resolveMatrixCategory({
        planningStatus: "CONFERMATA",
        projectStatus: "CONFERMATA",
        customerCommunicationStatus: "DA_RICONFERMARE",
      }),
    ).toBe("ATTESA_CLIENTE");
  });

  it("problema critico batte conferma", () => {
    expect(
      resolveMatrixCategory({
        greenLight: true,
        projectStatus: "GREEN_LIGHT",
        planningStatus: "CONFERMATA",
        openIssues: 1,
        blockingCount: 1,
      }),
    ).toBe("A_RISCHIO");
  });

  it("completato, non-commessa e proposta installatore", () => {
    expect(
      resolveMatrixCategory({
        planningStatus: "COMPLETATA",
        projectStatus: "COMPLETATA",
      }),
    ).toBe("COMPLETATO");
    expect(resolveMatrixCategory({ isUnavailable: true })).toBe("NON_DISPONIBILE");
    expect(
      resolveMatrixCategory({
        planningStatus: "CONFERMATA",
        projectStatus: "CONFERMATA",
        greenLight: true,
        hasPendingInstallerProposal: true,
      }),
    ).toBe("PROPOSTA");
  });
});

describe("mapPreplanningToProjectStatus", () => {
  it("mappa stati preplanning senza duplicare inutilmente il dominio", () => {
    expect(mapPreplanningToProjectStatus("PREPLANNED")).toEqual({
      status: "DA_COMPLETARE",
      planningStatus: "PREPIANIFICATA",
      isPreplanning: true,
    });
    expect(mapPreplanningToProjectStatus("CONFERMATO").isPreplanning).toBe(false);
    expect(mapPreplanningToProjectStatus("GREEN_LIGHT").status).toBe("GREEN_LIGHT");
  });
});
