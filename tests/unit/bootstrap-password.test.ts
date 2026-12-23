import { describe, expect, it } from "vitest";
import { resolveBootstrapAdminPassword } from "@/lib/auth/bootstrap-password";
import { checkPasswordStrength } from "@/lib/auth/password";

describe("resolveBootstrapAdminPassword", () => {
  it("usa BOOTSTRAP_ADMIN_PASSWORD se valida", () => {
    const resolved = resolveBootstrapAdminPassword("SicuraPassw0rd!");
    expect(resolved.source).toBe("env");
    expect(resolved.password).toBe("SicuraPassw0rd!");
  });

  it("rifiuta password env troppo debole", () => {
    expect(() => resolveBootstrapAdminPassword("short")).toThrow(
      /BOOTSTRAP_ADMIN_PASSWORD non valida/,
    );
  });

  it("genera password sicura se env assente (mai Admin123!)", () => {
    const resolved = resolveBootstrapAdminPassword(undefined);
    expect(resolved.source).toBe("generated");
    expect(resolved.password).not.toBe("Admin123!");
    expect(checkPasswordStrength(resolved.password).ok).toBe(true);
  });

  it("genera password diversa a ogni chiamata", () => {
    const a = resolveBootstrapAdminPassword("");
    const b = resolveBootstrapAdminPassword("");
    expect(a.password).not.toBe(b.password);
  });
});
