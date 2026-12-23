import { describe, expect, it } from "vitest";
import {
  buildSupplierWhereClause,
  can,
  canSeeInternalComments,
  canSeeProject,
  canSeeTeam,
  projectScopeFilter,
  type ScopedUser,
} from "@/lib/domain/permissions";
import { isInstallerRole } from "@/lib/domain/enums";
import { commentVisibilityFilter } from "@/lib/security/scope";

describe("isolamento multi-fornitore (server-side helpers)", () => {
  const alfa: ScopedUser = {
    id: "u-a",
    role: "INSTALLATORE_ADMIN",
    supplierId: "sup-alfa",
  };
  const beta: ScopedUser = {
    id: "u-b",
    role: "INSTALLATORE_USER",
    supplierId: "sup-beta",
  };
  const legacy: ScopedUser = {
    id: "u-l",
    role: "INSTALLATORE",
    supplierId: "sup-alfa",
  };
  const planner: ScopedUser = {
    id: "u-p",
    role: "PLANNER",
    supplierId: null,
  };

  it("1-3. Fornitore A non vede commesse/squadre/preplanning di B", () => {
    expect(canSeeProject(alfa, { supplierId: "sup-alfa" })).toBe(true);
    expect(canSeeProject(alfa, { supplierId: "sup-beta" })).toBe(false);
    expect(canSeeTeam(alfa, { supplierId: "sup-beta" })).toBe(false);
    expect(canSeeTeam(beta, { supplierId: "sup-alfa" })).toBe(false);
    expect(projectScopeFilter(alfa)).toEqual({ supplierId: "sup-alfa" });
    expect(buildSupplierWhereClause(beta)).toEqual({ supplierId: "sup-beta" });
  });

  it("5. Installatore non vede commenti interni", () => {
    expect(canSeeInternalComments("INSTALLATORE")).toBe(false);
    expect(canSeeInternalComments("INSTALLATORE_ADMIN")).toBe(false);
    expect(canSeeInternalComments("PLANNER")).toBe(true);
    expect(canSeeInternalComments("ADMIN")).toBe(true);
    expect(commentVisibilityFilter(alfa)).toEqual({
      deletedAt: null,
      visibility: "CONDIVISO_FORNITORE",
    });
    expect(commentVisibilityFilter(planner)).toEqual({ deletedAt: null });
  });

  it("6-7. Manipolare supplierId non amplia lo scope Installatore", () => {
    // Il filtro di sessione resta sul supplierId utente, non su parametri esterni
    expect(projectScopeFilter(alfa).supplierId).toBe("sup-alfa");
    expect(projectScopeFilter(alfa).supplierId).not.toBe("sup-beta");
  });

  it("10. KPI Installatore: no kpi.globali", () => {
    expect(can("INSTALLATORE", "kpi.visualizza")).toBe(true);
    expect(can("INSTALLATORE", "kpi.globali")).toBe(false);
    expect(can("INSTALLATORE_USER", "kpi.visualizza")).toBe(false);
    expect(can("PLANNER", "kpi.globali")).toBe(true);
  });

  it("13-14. Ruoli installer richiedono supplier; legacy resta compatibile", () => {
    expect(isInstallerRole("INSTALLATORE")).toBe(true);
    expect(isInstallerRole("INSTALLATORE_ADMIN")).toBe(true);
    expect(isInstallerRole("INSTALLATORE_USER")).toBe(true);
    expect(isInstallerRole("PLANNER")).toBe(false);
    expect(canSeeProject(legacy, { supplierId: "sup-alfa" })).toBe(true);
    expect(can("INSTALLATORE_USER", "squadre.gestisci")).toBe(false);
    expect(can("INSTALLATORE_ADMIN", "squadre.gestisci")).toBe(false);
  });

  it("15. Admin e Operations mantengono visibilita' globale", () => {
    const admin: ScopedUser = { id: "a", role: "ADMIN", supplierId: null };
    const ops: ScopedUser = {
      id: "o",
      role: "OPERATIONS_MANAGER",
      supplierId: null,
    };
    expect(canSeeProject(admin, { supplierId: "sup-beta" })).toBe(true);
    expect(canSeeProject(ops, { supplierId: "sup-alfa" })).toBe(true);
    expect(projectScopeFilter(admin)).toEqual({});
    expect(canSeeTeam(ops, { supplierId: "sup-beta" })).toBe(true);
  });
});
