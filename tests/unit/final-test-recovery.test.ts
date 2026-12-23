import { describe, expect, it } from "vitest";
import { changePlanningSchema } from "@/lib/validation/schemas";
import { OVERRIDE_REASON_MIN_LENGTH } from "@/lib/domain/override";
import { evaluateOverride } from "@/lib/domain/override";
import { teamIdentity, formatTeamIdentity } from "@/lib/domain/team-identity";
import { occupancyVisibleForPlannerFilter } from "@/lib/domain/matrix-filter";
import { mergeCatalogChoices } from "@/lib/services/config-options";
import {
  decideProjectCompletion,
  completionDueAt,
  DEFAULT_COMPLETION_DELAY_HOURS,
} from "@/lib/domain/project-completion";
import {
  listSchedaOperativaGaps,
  isSchedaOperativaComplete,
} from "@/lib/domain/scheda-operativa";
import { canUseCambiaPlanning } from "@/lib/domain/replanning";
import { denyInstallerOperationalWrite, type CurrentUser } from "@/lib/auth/guard";
import { PermissionError } from "@/lib/errors";
import {
  can,
  canSeeProject,
  installerMayMutate,
} from "@/lib/domain/permissions";
import {
  shouldMutateMainProject,
  mainProjectSnapshotEqual,
} from "@/lib/domain/planning-entity";
import { SETTING_KEYS, settingDefinition } from "@/lib/domain/settings";

function installer(id = "inst-a"): CurrentUser {
  return {
    id,
    email: `${id}@local.test`,
    username: id,
    fullName: "Installer",
    role: "INSTALLATORE",
    supplierId: "sup-a",
    supplierName: "Azienda A",
    mustChangePassword: false,
    sessionId: "s1",
  };
}

describe("FIX 1 — CAMBIA PLANNING: causa obbligatoria, note facoltative", () => {
  it("accetta causa selezionata con Note vuote (nessun minimo 10 caratteri)", () => {
    const parsed = changePlanningSchema.safeParse({
      projectId: "p1",
      teamId: "t1",
      startDate: "2026-09-01",
      endDate: "2026-09-03",
      reasonCode: "METEO",
      note: "",
    });
    expect(parsed.success).toBe(true);
  });

  it("rifiuta se manca la causa", () => {
    const parsed = changePlanningSchema.safeParse({
      projectId: "p1",
      teamId: "t1",
      startDate: "2026-09-01",
      endDate: "2026-09-03",
      reasonCode: "",
    });
    expect(parsed.success).toBe(false);
  });

  it("conserva il minimo 10 caratteri SOLO su override/Forza Planning", () => {
    const decision = evaluateOverride({
      checks: [
        {
          code: "READINESS",
          severity: "BLOCCO",
          title: "Scheda incompleta",
          detail: "manca",
        },
      ],
      role: "OPERATIONS_MANAGER",
      reason: "corto",
    });
    expect(decision.outcome).toBe("MOTIVAZIONE_MANCANTE");
    if (decision.outcome === "MOTIVAZIONE_MANCANTE") {
      expect(decision.message).toContain(String(OVERRIDE_REASON_MIN_LENGTH));
    }
  });
});

describe("FIX 2/5 — identità primaria azienda", () => {
  it("mostra Azienda poi Squadra, codice secondario", () => {
    const id = teamIdentity({
      supplierName: "CR Tech",
      teamName: "Squadra 1",
      teamCode: "SUB001-T01",
    });
    expect(id.primary).toBe("CR Tech");
    expect(id.secondary).toBe("Squadra 1");
    expect(
      formatTeamIdentity({
        supplierName: "CR Tech",
        teamName: "Squadra 1",
        teamCode: "SUB001-T01",
      }),
    ).toContain("CR Tech");
    expect(
      formatTeamIdentity({
        supplierName: "CR Tech",
        teamName: "Squadra 1",
        teamCode: "SUB001-T01",
      }),
    ).not.toMatch(/^SUB001-T01/);
  });

  it("con una sola squadra resta visibile l'azienda", () => {
    const id = teamIdentity({
      supplierName: "CR Tech",
      teamName: "CR Tech",
      teamCode: "SUB001-T01",
    });
    expect(id.primary).toBe("CR Tech");
    expect(id.secondary).toBe("SUB001-T01");
  });
});

describe("FIX 4 — cataloghi personalizzati non hardcoded", () => {
  it("mergeCatalogChoices include la voce nuova e conserva valori storici disattivati", () => {
    const merged = mergeCatalogChoices(
      [
        { code: "PLE", label: "PLE" },
        { code: "MULETTO_TEST", label: "Muletto TEST" },
      ],
      ["MULETTO_LEGACY"],
    );
    expect(merged.map((x) => x.code)).toEqual(
      expect.arrayContaining(["PLE", "MULETTO_TEST", "MULETTO_LEGACY"]),
    );
  });
});

describe("FIX 7 — filtro planning per team/fornitore, non per project.supplierId", () => {
  const mainA1 = {
    teamId: "a1",
    teamSupplierId: "sup-a",
    projectSupplierId: "azienda-committente",
    kind: "ASSIGNMENT",
  };
  const mainA2 = {
    teamId: "a2",
    teamSupplierId: "sup-a",
    projectSupplierId: "azienda-committente",
    kind: "ASSIGNMENT",
  };
  const mainB1 = {
    teamId: "b1",
    teamSupplierId: "sup-b",
    projectSupplierId: "azienda-committente",
    kind: "ASSIGNMENT",
  };
  const retA1 = {
    teamId: "a1",
    teamSupplierId: "sup-a",
    projectSupplierId: "azienda-committente",
    kind: "RETURN",
  };
  const snagA1 = {
    teamId: "a1",
    teamSupplierId: "sup-a",
    projectSupplierId: "azienda-committente",
    kind: "SNAG",
  };
  const ferieA1 = {
    teamId: "a1",
    teamSupplierId: "sup-a",
    projectSupplierId: null,
    kind: "AVAILABILITY",
  };
  const all = [mainA1, mainA2, mainB1, retA1, snagA1, ferieA1];

  it("Tutti: tutti gli occupancy restano visibili", () => {
    expect(all.every((row) => occupancyVisibleForPlannerFilter(row, {}))).toBe(
      true,
    );
  });

  it("Filtro Azienda A: A1+A2 con return/snag/ferie; B1 escluso", () => {
    const visible = all.filter((row) =>
      occupancyVisibleForPlannerFilter(row, { supplierId: "sup-a" }),
    );
    expect(visible).toEqual(
      expect.arrayContaining([mainA1, mainA2, retA1, snagA1, ferieA1]),
    );
    expect(visible).not.toContainEqual(mainB1);
  });

  it("Filtro Team A1: tutti gli occupancy di A1, nessuno di A2/B1", () => {
    const visible = all.filter((row) =>
      occupancyVisibleForPlannerFilter(row, { teamId: "a1" }),
    );
    expect(visible).toEqual([mainA1, retA1, snagA1, ferieA1]);
  });

  it("il filtro non usa project.supplierId (non nasconde commesse sulla squadra giusta)", () => {
    expect(
      occupancyVisibleForPlannerFilter(mainA1, { supplierId: "sup-a" }),
    ).toBe(true);
    expect(
      occupancyVisibleForPlannerFilter(mainA1, {
        supplierId: "azienda-committente",
      }),
    ).toBe(false);
  });
});

describe("FIX 8 — completamento automatico commessa", () => {
  it("default delay 24 ore e setting catalogato", () => {
    expect(DEFAULT_COMPLETION_DELAY_HOURS).toBe(24);
    const def = settingDefinition(SETTING_KEYS.completionDelayHours);
    expect(def?.defaultValue).toBe("24");
  });

  it("completa solo dopo max(end) + delay, se non ci sono interventi aperti", () => {
    const lastEnd = new Date("2026-09-01T12:00:00.000Z");
    const due = completionDueAt(lastEnd, 24);
    const decision = decideProjectCompletion({
      projectStatus: "CONFERMATA",
      delayHours: 24,
      now: due,
      entities: [
        {
          kind: "ASSIGNMENT",
          status: "ATTIVA",
          startDate: new Date("2026-08-31T08:00:00.000Z"),
          endDate: lastEnd,
        },
      ],
    });
    expect(decision.action).toBe("COMPLETE");
  });

  it("non completa se esiste un ritorno/snag futuro", () => {
    const decision = decideProjectCompletion({
      projectStatus: "CONFERMATA",
      delayHours: 24,
      now: new Date("2026-09-10T12:00:00.000Z"),
      entities: [
        {
          kind: "ASSIGNMENT",
          status: "ATTIVA",
          startDate: new Date("2026-08-01T08:00:00.000Z"),
          endDate: new Date("2026-08-02T18:00:00.000Z"),
        },
        {
          kind: "RETURN",
          status: "PIANIFICATO",
          startDate: new Date("2026-09-20T08:00:00.000Z"),
          endDate: new Date("2026-09-20T18:00:00.000Z"),
        },
      ],
    });
    expect(decision.action).toBe("NONE");
  });

  it("riapre una commessa completata se nasce un nuovo intervento", () => {
    const decision = decideProjectCompletion({
      projectStatus: "COMPLETATA",
      delayHours: 24,
      now: new Date("2026-09-10T12:00:00.000Z"),
      entities: [
        {
          kind: "SNAG",
          status: "PIANIFICATO",
          startDate: new Date("2026-09-12T08:00:00.000Z"),
          endDate: new Date("2026-09-12T18:00:00.000Z"),
        },
      ],
    });
    expect(decision.action).toBe("REOPEN");
  });

  it("ignora interventi annullati", () => {
    const decision = decideProjectCompletion({
      projectStatus: "CONFERMATA",
      delayHours: 0,
      now: new Date("2026-09-10T12:00:00.000Z"),
      entities: [
        {
          kind: "RETURN",
          status: "ANNULLATO",
          startDate: new Date("2026-09-01T08:00:00.000Z"),
          endDate: new Date("2026-09-01T18:00:00.000Z"),
        },
      ],
    });
    expect(decision.action).toBe("NONE");
  });
});

describe("FIX 9 — Planner operativo, Installer no", () => {
  it("Planner può CAMBIA PLANNING anche se non è plannerId della commessa", () => {
    expect(
      canUseCambiaPlanning({
        role: "PLANNER",
        permissionModifica: true,
        plannerId: "altro",
        userId: "planner-1",
      }),
    ).toBe(true);
  });

  it("Installer non eredita i permessi operativi del Planner", () => {
    for (const permission of [
      "pianificazione.modifica",
      "readiness.aggiorna",
      "ritorni.gestisci",
      "proposta.valuta",
      "commesse.modifica",
    ] as const) {
      expect(can("INSTALLATORE", permission)).toBe(false);
      expect(installerMayMutate(permission)).toBe(false);
    }
    expect(() => denyInstallerOperationalWrite(installer())).toThrow(
      PermissionError,
    );
  });
});

describe("FIX 11/12 — isolamento e read-only Installer", () => {
  it("Installer A non vede commessa del fornitore B", () => {
    expect(canSeeProject(installer(), { supplierId: "sup-a" })).toBe(true);
    expect(canSeeProject(installer(), { supplierId: "sup-b" })).toBe(false);
  });

  it("Installer non può aggiornare scheda operativa (permesso + deny write)", () => {
    expect(can("INSTALLATORE", "readiness.aggiorna")).toBe(false);
    expect(() => denyInstallerOperationalWrite(installer())).toThrow(
      PermissionError,
    );
  });
});

describe("planning entity invariant — Return/Snag non spostano il main", () => {
  it("shouldMutateMainProject è false per RETURN e SNAG", () => {
    expect(shouldMutateMainProject("RETURN")).toBe(false);
    expect(shouldMutateMainProject("SNAG")).toBe(false);
    expect(shouldMutateMainProject("CAPACITY_BLOCK")).toBe(false);
    expect(shouldMutateMainProject("MAIN_ASSIGNMENT")).toBe(true);
  });

  it("snapshot padre invariato", () => {
    const snap = {
      plannedStart: new Date("2026-09-01"),
      plannedEnd: new Date("2026-09-03"),
      assignedTeamId: "t1",
      durationDays: 3,
    };
    expect(mainProjectSnapshotEqual(snap, { ...snap })).toBe(true);
    expect(
      mainProjectSnapshotEqual(snap, { ...snap, assignedTeamId: "t2" }),
    ).toBe(false);
  });
});

describe("FIX 3 — LIFT_ON_SITE non è un capacity conflict", () => {
  it("il gap è operativo (LIFT_ON_SITE) e non un codice capacità", () => {
    const gaps = listSchedaOperativaGaps({
      siteAccess: "AZIENDA_TECNICI_ACCREDITATI",
      hsDocs: "DOC_APPROVATA",
      electrical: ["NESSUNA"],
      civil: ["NESSUNA"],
      otherWorks: "Nessuna",
      otherWorksNa: true,
      delivery: "GIA_CONSEGNATO",
      unloading: "CLIENTE",
      liftResponsibility: "AZIENDA",
      liftTypes: ["PLE"],
      liftOnSiteStatus: "DA_VERIFICARE",
    });
    expect(gaps.map((g) => g.code)).toContain("LIFT_ON_SITE");
    expect(gaps.some((g) => /capacit/i.test(g.code))).toBe(false);
    expect(
      isSchedaOperativaComplete({
        siteAccess: "AZIENDA_TECNICI_ACCREDITATI",
        hsDocs: "DOC_APPROVATA",
        electrical: ["NESSUNA"],
        civil: ["NESSUNA"],
        otherWorks: "Nessuna",
        otherWorksNa: true,
        delivery: "GIA_CONSEGNATO",
        unloading: "CLIENTE",
        liftResponsibility: "AZIENDA",
        liftTypes: ["PLE"],
        liftOnSiteStatus: "CONFERMATO",
      }),
    ).toBe(true);
  });
});
