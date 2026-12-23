import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { redactMailSecrets } from "@/lib/services/mailer";
import { canSeeProject, canSeeTeam } from "@/lib/domain/permissions";

describe("production readiness hardening regressions", () => {
  it("scheda operativa usa loadProjectForUser (anti-IDOR fornitore)", () => {
    const src = readFileSync(
      path.join(process.cwd(), "src", "app", "actions", "scheda-operativa.ts"),
      "utf8",
    );
    expect(src).toMatch(/loadProjectForUser/);
    expect(src).not.toMatch(
      /prisma\.project\.findFirst\(\s*\{\s*where:\s*\{\s*id:\s*data\.projectId/,
    );
  });

  it("update squadra verifica supplierId esistente per Installatore", () => {
    const src = readFileSync(
      path.join(process.cwd(), "src", "app", "actions", "teams.ts"),
      "utf8",
    );
    expect(src).toMatch(/existing\.supplierId !== user\.supplierId/);
  });

  it("nessun indirizzo personale hardcoded nei default recovery", () => {
    const files = [
      path.join("src", "lib", "env.ts"),
      path.join("src", "lib", "domain", "settings.ts"),
      path.join("src", "lib", "services", "settings.ts"),
      path.join(".env.example"),
    ];
    for (const rel of files) {
      const text = readFileSync(path.join(process.cwd(), rel), "utf8");
      expect(text.toLowerCase()).not.toContain("thomas.play79");
    }
  });

  it("redactMailSecrets nasconde password temporanea", () => {
    const raw = "Password temporanea: SuperSecret99!\nAltro testo";
    expect(redactMailSecrets(raw)).toContain("[REDACTED]");
    expect(redactMailSecrets(raw)).not.toContain("SuperSecret99");
  });

  it("START-PLANNING-TOOL.cmd avvia one-click-local (poi start-production.ps1)", () => {
    const cmd = readFileSync(
      path.join(process.cwd(), "START-PLANNING-TOOL.cmd"),
      "utf8",
    );
    expect(cmd).toMatch(/one-click-local\.ps1/);
    expect(cmd).toMatch(/start-production\.ps1/);
    expect(cmd).toMatch(/ONE Node process|singolo processo/i);
    const local = readFileSync(
      path.join(process.cwd(), "scripts", "one-click-local.ps1"),
      "utf8",
    );
    expect(local).toMatch(/start-production\.ps1/);
  });

  it("isolamento fornitore resta la regola di dominio", () => {
    const user = {
      id: "u1",
      role: "INSTALLATORE_USER" as const,
      supplierId: "a",
    };
    expect(canSeeProject(user, { supplierId: "b" })).toBe(false);
    expect(canSeeTeam(user, { supplierId: "b" })).toBe(false);
  });
});
