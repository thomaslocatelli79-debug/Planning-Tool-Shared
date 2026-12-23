import { describe, expect, it } from "vitest";
import {
  ALLOWED_TRANSITIONS,
  canSetStatus,
  canTransition,
  planningStatusAfterProposal,
  projectStatusAfterProposal,
  revisionLabel,
} from "@/lib/domain/workflow";
import { PROJECT_STATUSES, ROLES } from "@/lib/domain/enums";

describe("transizioni di stato", () => {
  it("consente il percorso standard del workflow", () => {
    const path = [
      "BOZZA",
      "DA_COMPLETARE",
      "PRONTA_PER_PROPOSTA",
      "PROPOSTA",
      "CONTROPROPOSTA",
      "PRECONFERMATA",
      "CONFERMATA",
      "GREEN_LIGHT",
      "IN_CORSO",
      "COMPLETATA",
      "ARCHIVIATA",
    ] as const;

    for (let i = 0; i < path.length - 1; i += 1) {
      const result = canTransition(path[i]!, path[i + 1]!);
      expect(result.allowed, `${path[i]} -> ${path[i + 1]}`).toBe(true);
    }
  });

  it("rifiuta i salti non ammessi spiegando il motivo", () => {
    const result = canTransition("BOZZA", "GREEN_LIGHT");
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toContain("Draft");
    }
  });

  it("considera valido lo stato invariato", () => {
    for (const status of PROJECT_STATUSES) {
      expect(canTransition(status, status).allowed).toBe(true);
    }
  });

  it("una commessa archiviata non cambia piu' stato", () => {
    expect(ALLOWED_TRANSITIONS.ARCHIVIATA).toHaveLength(0);
    expect(canTransition("ARCHIVIATA", "IN_CORSO").allowed).toBe(false);
  });

  it("una commessa completata puo' solo essere archiviata", () => {
    expect(canTransition("COMPLETATA", "ARCHIVIATA").allowed).toBe(true);
    expect(canTransition("COMPLETATA", "IN_CORSO").allowed).toBe(false);
  });

  it("una commessa sospesa puo' rientrare nel flusso", () => {
    expect(canTransition("SOSPESA", "CONFERMATA").allowed).toBe(true);
    expect(canTransition("SOSPESA", "PROPOSTA").allowed).toBe(true);
  });
});

describe("canSetStatus", () => {
  it("Installatore e Viewer non cambiano lo stato della commessa", () => {
    expect(canSetStatus("INSTALLATORE", "CONFERMATA")).toBe(false);
    expect(canSetStatus("VIEWER", "CONFERMATA")).toBe(false);
  });

  it("annullamento, archiviazione e sospensione solo a Operations e Admin", () => {
    for (const status of ["ANNULLATA", "ARCHIVIATA", "SOSPESA"] as const) {
      expect(canSetStatus("ADMIN", status)).toBe(true);
      expect(canSetStatus("OPERATIONS_MANAGER", status)).toBe(true);
      expect(canSetStatus("PLANNER", status)).toBe(false);
    }
  });

  it("il Planner imposta gli stati ordinari", () => {
    expect(canSetStatus("PLANNER", "PRONTA_PER_PROPOSTA")).toBe(true);
    expect(canSetStatus("PLANNER", "CONFERMATA")).toBe(true);
  });

  it("nessun ruolo sconosciuto ottiene privilegi", () => {
    for (const role of ROLES) {
      const allowed = canSetStatus(role, "ARCHIVIATA");
      expect(allowed).toBe(role === "ADMIN" || role === "OPERATIONS_MANAGER");
    }
  });
});

describe("stati derivati dagli eventi di pianificazione", () => {
  it("mappa proposta, controproposta e conferma", () => {
    expect(planningStatusAfterProposal("PROPOSTA")).toBe("IN_PROPOSTA");
    expect(planningStatusAfterProposal("CONTROPROPOSTA")).toBe("IN_CONTROPROPOSTA");
    expect(planningStatusAfterProposal("CONFERMA_FINALE")).toBe("CONFERMATA");
    expect(planningStatusAfterProposal("ALTRO")).toBe("IN_PROPOSTA");
  });

  it("aggiorna lo stato commessa senza toccare quelle chiuse", () => {
    expect(projectStatusAfterProposal("PRONTA_PER_PROPOSTA", "PROPOSTA")).toBe("PROPOSTA");
    expect(projectStatusAfterProposal("PROPOSTA", "CONTROPROPOSTA")).toBe("CONTROPROPOSTA");
    expect(projectStatusAfterProposal("CONTROPROPOSTA", "CONFERMA_FINALE")).toBe("CONFERMATA");
    expect(projectStatusAfterProposal("ANNULLATA", "PROPOSTA")).toBe("ANNULLATA");
    expect(projectStatusAfterProposal("ARCHIVIATA", "PROPOSTA")).toBe("ARCHIVIATA");
  });
});

describe("etichette delle revisioni", () => {
  it("numera proposte e controproposte", () => {
    expect(revisionLabel("PROPOSTA", 1)).toBe("Proposta 1");
    expect(revisionLabel("CONTROPROPOSTA", 2)).toBe("Controproposta 2");
    expect(revisionLabel("CONFERMA_FINALE", 3)).toBe("Conferma finale");
    expect(revisionLabel("RICHIESTA_INFORMAZIONI", 1)).toContain("Richiesta informazioni");
  });
});
