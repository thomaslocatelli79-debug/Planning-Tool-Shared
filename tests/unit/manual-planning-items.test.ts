import { describe, expect, it } from "vitest";
import {
  canCancelPlannedReturn,
  canRemoveCapacityBlock,
  capacityHoldCounts,
  countOperationalReturns,
  countsTowardReturnKpi,
  shouldAnnulLinkedIssue,
} from "@/lib/domain/manual-planning-items";
import { can } from "@/lib/domain/permissions";
import {
  decidePackagedDatabaseBootstrap,
  looksLikeSqliteHeader,
  packagedDatabaseAlreadyPresent,
  packagedLegacyDbCandidates,
} from "@/lib/domain/desktop-runtime";

describe("annulla ritorno/snag", () => {
  it("PIANIFICATO è annullabile e non conta più nel KPI", () => {
    expect(canCancelPlannedReturn({ status: "PIANIFICATO" }).ok).toBe(true);
    expect(
      countsTowardReturnKpi({ type: "RITORNO", status: "PIANIFICATO" }),
    ).toBe(true);
    expect(
      countsTowardReturnKpi({ type: "RITORNO", status: "ANNULLATO" }),
    ).toBe(false);
    const kpi = countOperationalReturns([
      { type: "RITORNO", status: "ANNULLATO" },
      { type: "SNAG", status: "PIANIFICATO" },
      { type: "RITORNO", status: "PIANIFICATO", deletedAt: new Date() },
    ]);
    expect(kpi.returnsCount).toBe(0);
    expect(kpi.snagCount).toBe(1);
  });

  it("completato non si annulla come inserimento errato", () => {
    expect(canCancelPlannedReturn({ status: "COMPLETATO" }).ok).toBe(false);
    expect(canCancelPlannedReturn({ status: "ANNULLATO" }).ok).toBe(false);
  });

  it("problema collegato aperto si annulla, storico risolto no", () => {
    expect(
      shouldAnnulLinkedIssue({
        issueStatus: "APERTO",
        followUpType: "SNAG",
        returnType: "SNAG",
      }),
    ).toBe(true);
    expect(
      shouldAnnulLinkedIssue({
        issueStatus: "RISOLTO",
        followUpType: "SNAG",
        returnType: "SNAG",
      }),
    ).toBe(false);
  });
});

describe("rimuovi capacity block", () => {
  it("solo NON_DISPONIBILE di matrice, non availability Installer", () => {
    expect(canRemoveCapacityBlock({ status: "NON_DISPONIBILE" }).ok).toBe(true);
    expect(canRemoveCapacityBlock({ status: "DISPONIBILE" }).ok).toBe(false);
    expect(
      canRemoveCapacityBlock({
        status: "NON_DISPONIBILE",
        deletedAt: new Date(),
      }).ok,
    ).toBe(false);
  });

  it("dopo rimozione la hold non occupa più capacità", () => {
    const holds = [
      { kind: "INDISPONIBILITA" as const, id: "a" },
      { kind: "ASSEGNAZIONE" as const, id: "b" },
    ];
    expect(capacityHoldCounts(holds)).toBe(2);
    expect(
      capacityHoldCounts(holds, { kind: "INDISPONIBILITA", id: "a" }),
    ).toBe(1);
  });
});

describe("RBAC / isolation annullamento", () => {
  it("Installer non gestisce ritorni né modifica planning", () => {
    expect(can("INSTALLATORE", "ritorni.gestisci")).toBe(false);
    expect(can("INSTALLATORE_USER", "pianificazione.modifica")).toBe(false);
    expect(can("PLANNER", "ritorni.gestisci")).toBe(true);
    expect(can("ADMIN", "pianificazione.modifica")).toBe(true);
    expect(can("VIEWER", "ritorni.gestisci")).toBe(false);
  });
});

describe("DB packaged bootstrap / no overwrite", () => {
  it("se il packaged esiste non importa nulla", () => {
    expect(
      packagedDatabaseAlreadyPresent({ exists: true, bytes: 700000 }),
    ).toBe(true);
    const decision = decidePackagedDatabaseBootstrap({
      packagedExists: true,
      packagedBytes: 700000,
      candidates: [
        {
          path: "C:\\legacy\\planner.db",
          exists: true,
          bytes: 999,
          sqliteHeaderOk: true,
        },
      ],
    });
    expect(decision.action).toBe("use-existing");
  });

  it("file vuoto packaged non blocca un import legacy valido", () => {
    const decision = decidePackagedDatabaseBootstrap({
      packagedExists: true,
      packagedBytes: 0,
      candidates: [
        {
          path: "D:\\backup\\planner.db",
          exists: true,
          bytes: 2048,
          sqliteHeaderOk: true,
        },
      ],
    });
    expect(decision).toEqual({
      action: "import-legacy",
      source: "D:\\backup\\planner.db",
      reason: "first-run-legacy",
    });
  });

  it("senza legacy crea DB vuoto", () => {
    expect(
      decidePackagedDatabaseBootstrap({
        packagedExists: false,
        packagedBytes: 0,
        candidates: [],
      }).action,
    ).toBe("create-empty");
  });

  it("candidati generalizzabili, nessun path Desktop\\Planning hardcoded", () => {
    const list = packagedLegacyDbCandidates({
      LOCALAPPDATA: "C:\\Users\\Somebody\\AppData\\Local",
      PLANNING_LEGACY_DB: "E:\\usb\\planner.db",
    });
    expect(list.some((p) => /Desktop\\Planning/i.test(p))).toBe(false);
    expect(list[0]?.replace(/\\/g, "/")).toMatch(/E:\/usb\/planner\.db$/);
    expect(list.some((p) => p.includes("PlanningTool") && p.includes("import"))).toBe(
      true,
    );
    expect(
      list
        .filter((p) => /AppData\\Local/i.test(p))
        .every((p) => p.includes("PlanningTool") && p.includes("import")),
    ).toBe(true);
    expect(looksLikeSqliteHeader("SQLite format 3\u0000")).toBe(true);
    expect(looksLikeSqliteHeader("not sqlite")).toBe(false);
  });
});
