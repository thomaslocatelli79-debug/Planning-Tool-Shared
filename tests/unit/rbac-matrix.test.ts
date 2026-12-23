import { describe, expect, it } from "vitest";
import { can, canSeeProject, type Permission } from "@/lib/domain/permissions";
import { canUseCambiaPlanning } from "@/lib/domain/replanning";
import { denyInstallerOperationalWrite, type CurrentUser } from "@/lib/auth/guard";
import { PermissionError } from "@/lib/errors";

/**
 * Matrice RBAC obbligatoria FINAL TEST recovery.
 * OM: come implementazione attuale (Forza Planning sì; utenti/impostazioni/backup no).
 * Planner: autorità operativa completa, senza funzioni Admin.
 */

type RoleUnderTest =
  | "ADMIN"
  | "OPERATIONS_MANAGER"
  | "PLANNER"
  | "INSTALLATORE";

function user(role: RoleUnderTest, supplierId: string | null = null): CurrentUser {
  return {
    id: `u-${role}`,
    email: `${role.toLowerCase()}@local.test`,
    username: role.toLowerCase(),
    fullName: role,
    role,
    supplierId,
    supplierName: supplierId ? "Fornitore" : null,
    mustChangePassword: false,
    sessionId: "s",
  };
}

function cambia(role: RoleUnderTest): boolean {
  return canUseCambiaPlanning({
    role,
    permissionModifica: can(role, "pianificazione.modifica"),
    plannerId: "altro-planner",
    userId: "u-planner",
  });
}

describe("RBAC matrix FINAL TEST", () => {
  it("View all planning: Admin/OM/Planner sì, Installer no", () => {
    expect(canSeeProject(user("ADMIN"), { supplierId: "sup-b" })).toBe(true);
    expect(canSeeProject(user("OPERATIONS_MANAGER"), { supplierId: "sup-b" })).toBe(
      true,
    );
    expect(canSeeProject(user("PLANNER"), { supplierId: "sup-b" })).toBe(true);
    expect(
      canSeeProject(user("INSTALLATORE", "sup-a"), { supplierId: "sup-b" }),
    ).toBe(false);
  });

  it("View own planning: Installer A vede solo A", () => {
    expect(
      canSeeProject(user("INSTALLATORE", "sup-a"), { supplierId: "sup-a" }),
    ).toBe(true);
    expect(canSeeProject(user("PLANNER"), { supplierId: "sup-a" })).toBe(true);
  });

  it("Change official planning: Admin/OM/Planner sì, Installer no", () => {
    expect(cambia("ADMIN")).toBe(true);
    expect(cambia("OPERATIONS_MANAGER")).toBe(true);
    expect(cambia("PLANNER")).toBe(true);
    expect(cambia("INSTALLATORE")).toBe(false);
    expect(can("INSTALLATORE", "pianificazione.modifica")).toBe(false);
  });

  it("Edit operational sheet: Admin/OM/Planner sì, Installer no", () => {
    expect(can("ADMIN", "readiness.aggiorna")).toBe(true);
    expect(can("OPERATIONS_MANAGER", "readiness.aggiorna")).toBe(true);
    expect(can("PLANNER", "readiness.aggiorna")).toBe(true);
    expect(can("INSTALLATORE", "readiness.aggiorna")).toBe(false);
    expect(() =>
      denyInstallerOperationalWrite(user("INSTALLATORE", "sup-a")),
    ).toThrow(PermissionError);
    expect(() => denyInstallerOperationalWrite(user("PLANNER"))).not.toThrow();
  });

  it("Create return/snag: Admin/OM/Planner sì, Installer no", () => {
    expect(can("ADMIN", "ritorni.gestisci")).toBe(true);
    expect(can("OPERATIONS_MANAGER", "ritorni.gestisci")).toBe(true);
    expect(can("PLANNER", "ritorni.gestisci")).toBe(true);
    expect(can("INSTALLATORE", "ritorni.gestisci")).toBe(false);
  });

  it("Approve installer proposal: Admin/OM/Planner sì, Installer no", () => {
    expect(can("ADMIN", "proposta.valuta")).toBe(true);
    expect(can("OPERATIONS_MANAGER", "proposta.valuta")).toBe(true);
    expect(can("PLANNER", "proposta.valuta")).toBe(true);
    expect(can("INSTALLATORE", "proposta.valuta")).toBe(false);
  });

  it("Submit proposal: solo Installer", () => {
    expect(can("INSTALLATORE", "proposta.rispondi")).toBe(true);
    expect(can("PLANNER", "proposta.rispondi")).toBe(false);
  });

  it("Own availability: Installer sì", () => {
    expect(can("INSTALLATORE", "disponibilita.aggiorna")).toBe(true);
    expect(can("PLANNER", "disponibilita.aggiorna")).toBe(false);
  });

  it("Other supplier data: Installer A no", () => {
    expect(
      canSeeProject(user("INSTALLATORE", "sup-a"), { supplierId: "sup-b" }),
    ).toBe(false);
  });

  it("Admin settings / users / backup: solo Admin (OM e Planner no)", () => {
    const adminOnly: Permission[] = [
      "impostazioni.gestisci",
      "utenti.gestisci",
      "backup.gestisci",
      "personalizzazione.gestisci",
    ];
    for (const permission of adminOnly) {
      expect(can("ADMIN", permission), permission).toBe(true);
      expect(can("OPERATIONS_MANAGER", permission), permission).toBe(false);
      expect(can("PLANNER", permission), permission).toBe(false);
      expect(can("INSTALLATORE", permission), permission).toBe(false);
    }
  });
});
