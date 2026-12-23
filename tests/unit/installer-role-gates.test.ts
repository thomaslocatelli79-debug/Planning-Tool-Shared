import { describe, expect, it } from "vitest";
import { denyInstallerOperationalWrite, type CurrentUser } from "@/lib/auth/guard";
import { isInstallerRole } from "@/lib/domain/enums";
import { PermissionError } from "@/lib/errors";
import {
  canSeeProject,
  canSeeTeam,
  projectScopeFilter,
} from "@/lib/domain/permissions";

function installerUser(role: CurrentUser["role"] = "INSTALLATORE"): CurrentUser {
  return {
    id: "u1",
    email: "inst@local.test",
    username: "inst",
    fullName: "Installatore",
    role,
    supplierId: "sup-a",
    supplierName: "Alfa",
    mustChangePassword: false,
    sessionId: "s1",
  };
}

/**
 * Protezione regressione: i ruoli INSTALLATORE_ADMIN/USER devono
 * essere trattati come installer scoped, non come ruoli Azienda.
 */
describe("installer role gates (regressione isolamento)", () => {
  const roles = ["INSTALLATORE", "INSTALLATORE_ADMIN", "INSTALLATORE_USER"] as const;

  it.each(roles)("%s e' riconosciuto come installer role", (role) => {
    expect(isInstallerRole(role)).toBe(true);
  });

  it.each(roles)("%s non vede progetti di altro fornitore", (role) => {
    const user = { id: "u1", role, supplierId: "sup-a" };
    expect(canSeeProject(user, { supplierId: "sup-a" })).toBe(true);
    expect(canSeeProject(user, { supplierId: "sup-b" })).toBe(false);
    expect(canSeeTeam(user, { supplierId: "sup-b" })).toBe(false);
    expect(projectScopeFilter(user)).toEqual({ supplierId: "sup-a" });
  });

  it.each(roles)("%s viene rifiutato da denyInstallerOperationalWrite", (role) => {
    expect(() => denyInstallerOperationalWrite(installerUser(role))).toThrow(
      PermissionError,
    );
  });

  it("Planner non e' bloccato da denyInstallerOperationalWrite", () => {
    expect(() =>
      denyInstallerOperationalWrite({
        ...installerUser("PLANNER"),
        role: "PLANNER",
        supplierId: null,
        supplierName: null,
      }),
    ).not.toThrow();
  });

  it("confronto naive === INSTALLATORE e' insufficiente (documenta il bug storico)", () => {
    // Questo test fissa l'aspettativa corretta: non usare role === "INSTALLATORE".
    const roleName: string = "INSTALLATORE_ADMIN";
    expect(isInstallerRole(roleName)).toBe(true);
    expect(roleName === "INSTALLATORE").toBe(false);
  });
});
