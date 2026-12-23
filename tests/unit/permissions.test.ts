import { describe, expect, it } from "vitest";
import {
  can,
  canAny,
  canRegisterCustomerContact,
  canSeeProject,
  PERMISSIONS,
  projectScopeFilter,
  ROLE_PERMISSIONS,
  type ScopedUser,
} from "@/lib/domain/permissions";
import { ROLES } from "@/lib/domain/enums";

describe("matrice permessi", () => {
  it("l'Admin ha tutti i permessi", () => {
    for (const permission of PERMISSIONS) {
      expect(can("ADMIN", permission), permission).toBe(true);
    }
  });

  it("solo l'Admin gestisce utenti, impostazioni, personalizzazione e backup", () => {
    for (const permission of [
      "utenti.gestisci",
      "impostazioni.gestisci",
      "personalizzazione.gestisci",
      "fornitori.importa",
      "backup.gestisci",
    ] as const) {
      for (const role of ROLES) {
        expect(can(role, permission), `${role}/${permission}`).toBe(role === "ADMIN");
      }
    }
  });

  it("HS_USER revisiona H&S senza amministrazione", () => {
    expect(can("HS_USER", "hs.revisiona")).toBe(true);
    expect(can("HS_USER", "commesse.visualizza")).toBe(true);
    expect(can("HS_USER", "personalizzazione.gestisci")).toBe(false);
    expect(can("HS_USER", "greenlight.concedi")).toBe(false);
    expect(can("HS_USER", "kpi.globali")).toBe(false);
  });

  it("il Viewer e' in sola lettura", () => {
    const writePermissions = PERMISSIONS.filter(
      (permission) =>
        !["commesse.visualizza", "squadre.visualizza", "kpi.visualizza", "notifiche.proprie"].includes(
          permission,
        ),
    );
    for (const permission of writePermissions) {
      expect(can("VIEWER", permission), permission).toBe(false);
    }
    expect(can("VIEWER", "commesse.visualizza")).toBe(true);
  });

  it("l'Installatore non registra il contatto cliente ne' usa Forza Planning", () => {
    expect(canRegisterCustomerContact("INSTALLATORE")).toBe(false);
    expect(can("INSTALLATORE", "greenlight.concedi")).toBe(false);
    expect(can("INSTALLATORE", "greenlight.forza")).toBe(false);
    expect(can("INSTALLATORE", "force_planning.esegui")).toBe(false);
    expect(can("INSTALLATORE", "force_planning.configura")).toBe(false);
    expect(can("INSTALLATORE", "readiness.riservata")).toBe(false);
    expect(can("INSTALLATORE", "commesse.modifica")).toBe(false);
    expect(can("INSTALLATORE", "override.conflitti")).toBe(false);
  });

  it("l'Installatore è in sola lettura sul planning, ma dichiara disponibilità propri team", () => {
    for (const permission of [
      "pianificazione.assegna_squadra",
      "problemi.crea",
      "problemi.gestisci",
      "avanzamento.aggiorna",
      "readiness.aggiorna",
      "ritorni.gestisci",
      "commesse.modifica",
      "pianificazione.modifica",
    ] as const) {
      expect(can("INSTALLATORE", permission), permission).toBe(false);
      expect(can("INSTALLATORE_ADMIN", permission), permission).toBe(false);
      expect(can("INSTALLATORE_USER", permission), permission).toBe(false);
    }
    expect(can("INSTALLATORE", "disponibilita.aggiorna")).toBe(true);
    expect(can("INSTALLATORE_ADMIN", "disponibilita.aggiorna")).toBe(true);
    expect(can("INSTALLATORE_USER", "disponibilita.aggiorna")).toBe(true);
    expect(can("INSTALLATORE", "proposta.rispondi")).toBe(true);
    expect(can("INSTALLATORE", "commenti.scrivi")).toBe(true);
    expect(can("INSTALLATORE", "commesse.visualizza")).toBe(true);
  });

  it("il Planner non usa Forza Planning (least privilege)", () => {
    expect(can("PLANNER", "greenlight.concedi")).toBe(true);
    expect(can("PLANNER", "greenlight.forza")).toBe(false);
    expect(can("PLANNER", "force_planning.esegui")).toBe(false);
    expect(can("PLANNER", "force_planning.configura")).toBe(false);
    expect(can("PLANNER", "override.conflitti")).toBe(false);
    expect(canRegisterCustomerContact("PLANNER")).toBe(true);
  });

  it("il Planner non gestisce utenti ne' squadre", () => {
    expect(can("PLANNER", "utenti.gestisci")).toBe(false);
    expect(can("PLANNER", "squadre.gestisci")).toBe(false);
    expect(can("PLANNER", "squadre.visualizza")).toBe(true);
  });

  it("Operations Manager forza Forza Planning e fa override, ma non tocca le impostazioni tecniche", () => {
    expect(can("OPERATIONS_MANAGER", "greenlight.forza")).toBe(true);
    expect(can("OPERATIONS_MANAGER", "force_planning.esegui")).toBe(true);
    expect(can("OPERATIONS_MANAGER", "force_planning.configura")).toBe(true);
    expect(can("OPERATIONS_MANAGER", "override.conflitti")).toBe(true);
    expect(can("OPERATIONS_MANAGER", "pianificazione.assegna_squadra")).toBe(true);
    expect(can("OPERATIONS_MANAGER", "impostazioni.gestisci")).toBe(false);
    expect(can("OPERATIONS_MANAGER", "utenti.gestisci")).toBe(false);
  });

  it("canAny accetta almeno un permesso valido", () => {
    expect(canAny("PLANNER", ["utenti.gestisci", "commesse.crea"])).toBe(true);
    expect(canAny("VIEWER", ["utenti.gestisci", "commesse.crea"])).toBe(false);
    expect(canAny("VIEWER", [])).toBe(false);
  });

  it("nessun ruolo dichiara permessi inesistenti o duplicati", () => {
    for (const role of ROLES) {
      const permissions = ROLE_PERMISSIONS[role];
      expect(new Set(permissions).size, role).toBe(permissions.length);
      for (const permission of permissions) {
        expect(PERMISSIONS).toContain(permission);
      }
    }
  });
});

describe("visibilita' delle commesse", () => {
  const installer: ScopedUser = { id: "u-1", role: "INSTALLATORE", supplierId: "sup-1" };
  const planner: ScopedUser = { id: "u-2", role: "PLANNER", supplierId: null };

  it("l'Installatore vede solo le commesse del proprio fornitore", () => {
    expect(canSeeProject(installer, { supplierId: "sup-1" })).toBe(true);
    expect(canSeeProject(installer, { supplierId: "sup-2" })).toBe(false);
    expect(canSeeProject(installer, { supplierId: null })).toBe(false);
  });

  it("un Installatore senza fornitore non vede nulla", () => {
    const orphan: ScopedUser = { id: "u-3", role: "INSTALLATORE", supplierId: null };
    expect(canSeeProject(orphan, { supplierId: "sup-1" })).toBe(false);
    expect(projectScopeFilter(orphan).supplierId).toBe("__nessun_fornitore__");
  });

  it("gli altri ruoli vedono tutte le commesse", () => {
    expect(canSeeProject(planner, { supplierId: "sup-9" })).toBe(true);
    expect(canSeeProject(planner, { supplierId: null })).toBe(true);
    expect(projectScopeFilter(planner)).toEqual({});
  });

  it("il filtro Prisma limita il fornitore dell'Installatore", () => {
    expect(projectScopeFilter(installer)).toEqual({ supplierId: "sup-1" });
  });
});
