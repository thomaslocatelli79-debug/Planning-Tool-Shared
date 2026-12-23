import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { checkMutatingRequestProvenance } from "@/lib/security/csrf";
import { resolveBootstrapAdminPassword } from "@/lib/auth/bootstrap-password";

/**
 * Percorsi di recovery documentati come test di contratto (sicuri, senza
 * distruggere planner.db di produzione).
 */
describe("failure recovery contracts", () => {
  it("backup script e restore script esistono", () => {
    const root = process.cwd();
    expect(existsSync(path.join(root, "scripts", "backup.ps1"))).toBe(true);
    expect(existsSync(path.join(root, "scripts", "restore.ps1"))).toBe(true);
    expect(existsSync(path.join(root, "scripts", "update.ps1"))).toBe(true);
    expect(existsSync(path.join(root, "scripts", "stop-production.ps1"))).toBe(
      true,
    );
    expect(
      existsSync(path.join(root, "scripts", "reset-admin-password.cmd")),
    ).toBe(true);
  });

  it("update.ps1 esegue backup prima delle migrazioni (ordine documentato)", async () => {
    const { readFile } = await import("node:fs/promises");
    const text = await readFile(
      path.join(process.cwd(), "scripts", "update.ps1"),
      "utf8",
    );
    const backupIdx = text.toLowerCase().indexOf("backup.ps1");
    const migrateIdx = text.toLowerCase().indexOf("migrate");
    expect(backupIdx).toBeGreaterThanOrEqual(0);
    expect(migrateIdx).toBeGreaterThan(backupIdx);
  });

  it("seed produzione non usa fallback fisso Admin123!", () => {
    const generated = resolveBootstrapAdminPassword(undefined);
    expect(generated.password).not.toBe("Admin123!");
  });

  it("richiesta mutante cross-origin e' bloccata (CSRF)", () => {
    const result = checkMutatingRequestProvenance({
      method: "POST",
      host: "127.0.0.1:3000",
      origin: "https://attacker.example",
      referer: null,
      secFetchSite: "cross-site",
    });
    expect(result.ok).toBe(false);
  });
});
