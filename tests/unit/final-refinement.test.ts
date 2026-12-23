import { describe, expect, it } from "vitest";
import {
  formatMultiTeamConflictMessage,
  isDateOrDurationChange,
  needsMultiTeamSyncChoice,
  parseSelectedAssignmentIds,
  resolveSyncTargets,
  siblingChoiceLabel,
  type SiblingAllocation,
} from "@/lib/domain/team-sync";
import {
  bypassableForcePlanningWarnings,
  canConfigureForcePlanning,
  canExecuteForcePlanning,
  decideForcePlanning,
  isPhysicalCapacityCode,
  physicalCapacityChecks,
} from "@/lib/domain/force-planning";
import {
  asInstallerAvailabilityAction,
  availabilityStatusForAction,
  confirmImpactRequired,
  operationalConflictReason,
} from "@/lib/domain/installer-availability";
import { can, installerMayMutate } from "@/lib/domain/permissions";
import { evaluateOverride } from "@/lib/domain/override";
import { resolveMatrixCategory } from "@/lib/domain/matrix-category";
import type { Check } from "@/lib/domain/conflicts";

function sibling(
  id: string,
  code: string,
  extra: Partial<SiblingAllocation> = {},
): SiblingAllocation {
  return {
    id,
    teamId: `team-${id}`,
    teamCode: code,
    teamName: `Squadra ${code}`,
    startDate: new Date("2026-10-05"),
    endDate: new Date("2026-10-07"),
    durationDays: 3,
    technicians: 2,
    ...extra,
  };
}

describe("multi-team sync", () => {
  const a = sibling("a", "SQ1");
  const b = sibling("b", "SQ2", { supplierName: "Beta" });
  const c = sibling("c", "SQ3");

  it("1. due team, sync data", () => {
    expect(
      isDateOrDurationChange({
        oldStart: a.startDate,
        oldEnd: a.endDate,
        oldDuration: 3,
        newStart: new Date("2026-10-12"),
        newEnd: a.endDate,
        newDuration: 3,
      }),
    ).toBe(true);
    expect(
      needsMultiTeamSyncChoice({
        allocationMode: "MOVE",
        siblingCount: 2,
        dateOrDurationChanged: true,
      }),
    ).toBe(true);
    const targets = resolveSyncTargets({
      scope: "ALL",
      currentId: "a",
      siblings: [a, b],
      selectedIds: [],
    });
    expect(targets.map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("2. due team, sync durata", () => {
    expect(
      isDateOrDurationChange({
        oldStart: a.startDate,
        oldEnd: a.endDate,
        oldDuration: 3,
        newStart: a.startDate,
        newEnd: new Date("2026-10-08"),
        newDuration: 4,
      }),
    ).toBe(true);
  });

  it("3. due team, sync data+durata", () => {
    expect(
      isDateOrDurationChange({
        oldStart: a.startDate,
        oldEnd: a.endDate,
        oldDuration: 3,
        newStart: new Date("2026-10-12"),
        newEnd: new Date("2026-10-16"),
        newDuration: 5,
      }),
    ).toBe(true);
    expect(siblingChoiceLabel(b)).toContain("Beta");
  });

  it("4. modifica solo team corrente", () => {
    const targets = resolveSyncTargets({
      scope: "CURRENT",
      currentId: "a",
      siblings: [a, b],
      selectedIds: ["b"],
    });
    expect(targets).toHaveLength(1);
    expect(targets[0]?.id).toBe("a");
  });

  it("5. 3 team con sync", () => {
    const all = resolveSyncTargets({
      scope: "ALL",
      currentId: "a",
      siblings: [a, b, c],
      selectedIds: [],
    });
    expect(all).toHaveLength(3);
    const selected = resolveSyncTargets({
      scope: "SELECTED",
      currentId: "a",
      siblings: [a, b, c],
      selectedIds: parseSelectedAssignmentIds("b"),
    });
    expect(selected.map((t) => t.id).sort()).toEqual(["a", "b"]);
  });

  it("6. conflitto su uno dei team => nessuna modifica (messaggio chiaro)", () => {
    const message = formatMultiTeamConflictMessage([
      {
        teamId: "t2",
        teamCode: "SQ2",
        teamName: "Squadra 2",
        startDate: new Date("2026-10-12"),
        endDate: new Date("2026-10-12"),
        reason: "già occupata su COM-OTHER",
        conflictingProjectCode: "COM-OTHER",
      },
    ]);
    expect(message).toContain("Nessuna allocazione è stata modificata");
    expect(message).toContain("SQ2");
    expect(message).toContain("COM-OTHER");
    expect(message).toContain("12/10/2026");
  });

  it("non chiede sync su ADD_RESOURCE o cambio solo squadra", () => {
    expect(
      needsMultiTeamSyncChoice({
        allocationMode: "ADD_RESOURCE",
        siblingCount: 2,
        dateOrDurationChanged: true,
      }),
    ).toBe(false);
    expect(
      needsMultiTeamSyncChoice({
        allocationMode: "MOVE",
        siblingCount: 2,
        dateOrDurationChanged: false,
      }),
    ).toBe(false);
    expect(
      needsMultiTeamSyncChoice({
        allocationMode: "MOVE",
        siblingCount: 1,
        dateOrDurationChanged: true,
      }),
    ).toBe(false);
  });
});

describe("Forza Planning", () => {
  const occupancy: Check = {
    code: "SQUADRA_NON_DISPONIBILE",
    severity: "BLOCCO",
    title: "Squadra dichiarata non disponibile",
    detail: "Ferie",
  };
  const warning: Check = {
    code: "CLIENTE_NON_CONTATTATO",
    severity: "AVVISO",
    title: "Cliente non contattato",
    detail: "Manca il contatto",
  };

  it("3. disabilitato => impossibile usarlo", () => {
    const decision = decideForcePlanning({
      role: "ADMIN",
      enabled: false,
      reason: "Motivazione abbastanza lunga",
      physicalBlocks: [],
    });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) {
      expect(decision.code).toBe("FORZA_PLANNING_DISABILITATO");
    }
  });

  it("4. abilitato => solo ruolo autorizzato", () => {
    expect(canExecuteForcePlanning("ADMIN")).toBe(true);
    expect(canExecuteForcePlanning("OPERATIONS_MANAGER")).toBe(true);
    expect(canExecuteForcePlanning("PLANNER")).toBe(false);
    expect(canExecuteForcePlanning("INSTALLATORE")).toBe(false);
    expect(canConfigureForcePlanning("ADMIN")).toBe(true);
    expect(canConfigureForcePlanning("PLANNER")).toBe(false);
    const planner = decideForcePlanning({
      role: "PLANNER",
      enabled: true,
      reason: "Motivazione abbastanza lunga",
      physicalBlocks: [],
    });
    expect(planner.allowed).toBe(false);
  });

  it("5. non bypassa capacity conflict", () => {
    expect(isPhysicalCapacityCode("SQUADRA_NON_DISPONIBILE")).toBe(true);
    expect(physicalCapacityChecks([occupancy, warning])).toEqual([occupancy]);
    const decision = decideForcePlanning({
      role: "ADMIN",
      enabled: true,
      reason: "Motivazione abbastanza lunga",
      physicalBlocks: [occupancy],
    });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) expect(decision.code).toBe("CONFLITTO_CAPACITA");
  });

  it("6. motivazione obbligatoria", () => {
    const short = decideForcePlanning({
      role: "ADMIN",
      enabled: true,
      reason: "ok",
      physicalBlocks: [],
    });
    expect(short.allowed).toBe(false);
    if (!short.allowed) expect(short.code).toBe("MOTIVAZIONE_MANCANTE");
  });

  it("7. warning bypassati restano elencabili per audit", () => {
    const warnings = bypassableForcePlanningWarnings({
      checks: [occupancy, warning],
      missing: [{ code: "HS", label: "H&S da verificare", responsibility: "AZIENDA" }],
    });
    expect(warnings).toContain("Cliente non contattato");
    expect(warnings).toContain("H&S da verificare");
    expect(warnings.some((w) => w.includes("non disponibile"))).toBe(false);
  });
});

describe("Installer availability + isolation", () => {
  it("8. Installer modifica solo propri team (permesso + isolation helper)", () => {
    expect(can("INSTALLATORE", "disponibilita.aggiorna")).toBe(true);
    expect(can("INSTALLATORE", "pianificazione.modifica")).toBe(false);
    expect(installerMayMutate("disponibilita.aggiorna")).toBe(true);
    expect(installerMayMutate("pianificazione.modifica")).toBe(false);
  });

  it("9. Installer non modifica planning ufficiale", () => {
    expect(can("INSTALLATORE", "pianificazione.assegna_squadra")).toBe(false);
    expect(can("INSTALLATORE_USER", "force_planning.esegui")).toBe(false);
  });

  it("10. indisponibile non sposta allocazioni: solo conflitto operativo", () => {
    expect(availabilityStatusForAction("INDISPONIBILE")).toBe("NON_DISPONIBILE");
    expect(availabilityStatusForAction("ATTIVA")).toBe("DISPONIBILE");
    expect(asInstallerAvailabilityAction("DISATTIVA")).toBe("DISATTIVA");
    expect(
      confirmImpactRequired({ action: "INDISPONIBILE", impactedCount: 2 }),
    ).toBe(true);
    expect(confirmImpactRequired({ action: "ATTIVA", impactedCount: 2 })).toBe(false);
    expect(operationalConflictReason({ action: "INDISPONIBILE", weekKey: "2026-W40" })).toBe(
      "INDISPONIBILE:2026-W40",
    );
  });

  it("14. supplier isolation: installer non vede force planning ne' altri permessi", () => {
    expect(can("INSTALLATORE", "force_planning.esegui")).toBe(false);
    expect(can("INSTALLATORE", "override.conflitti")).toBe(false);
    expect(can("INSTALLATORE", "commesse.modifica")).toBe(false);
  });
});

describe("regressioni semantiche", () => {
  it("conflitto operativo in matrice = A rischio, senza Green Light", () => {
    expect(
      resolveMatrixCategory({
        operationalConflict: true,
        planningStatus: "CONFERMATA",
        projectStatus: "CONFERMATA",
      }),
    ).toBe("A_RISCHIO");
  });

  it("override non bypassa occupancy", () => {
    const decision = evaluateOverride({
      checks: [
        {
          code: "DOPPIA_ASSEGNAZIONE",
          severity: "BLOCCO",
          title: "Doppia assegnazione",
          detail: "Stessa squadra",
        },
      ],
      role: "ADMIN",
      reason: "Motivazione abbastanza lunga",
    });
    expect(decision.overridden).toBe(false);
  });
});
