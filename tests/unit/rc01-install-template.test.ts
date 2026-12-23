import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

function read(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

describe("RC-01 installation template", () => {
  it("keeps a safe version-controlled environment template", () => {
    const template = read(".env.example");
    expect(template).toContain('DATABASE_URL="file:../data/planner.db"');
    expect(template).toContain(
      'SESSION_SECRET="REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_32_CHARS"',
    );
    expect(template).toContain("HOSTNAME=127.0.0.1");
    expect(template).toContain("PORT=3000");
    expect(template).not.toMatch(/Admin123!/i);
    expect(template).not.toMatch(/BOOTSTRAP_ADMIN_PASSWORD=\S+/);
    expect(template).not.toMatch(/[A-Z]:\\Users\\/i);
    expect(template).not.toMatch(/SESSION_SECRET="(?!REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_32_CHARS)[^"]+"/);
  });

  it("allows only the safe template through gitignore", () => {
    const gitignore = read(".gitignore");
    expect(gitignore).toMatch(/^\.env$/m);
    expect(gitignore).toMatch(/^\.env\.\*$/m);
    expect(gitignore).toMatch(/^!\.env\.example$/m);
  });

  it("keeps the Windows installer ASCII-safe for PowerShell 5.1", () => {
    const script = read("scripts/install-windows.ps1");
    expect(script.startsWith("#Requires -Version 5.1")).toBe(true);
    expect([...script].every((char) => char.charCodeAt(0) < 128)).toBe(true);
    expect(script).toContain("REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_32_CHARS");
    expect(script).toContain("npm.cmd");
    expect(script).toContain("left unchanged");
    expect(script).toContain('$ErrorActionPreference = "Continue"');
    expect(script).toContain('"NODE_ENV"');
    expect(script).toContain('"--include=dev"');
  });

  it("starts the end-to-end server without a Windows shell so spaced paths work", () => {
    const script = read("scripts/e2e-server.mjs");
    expect(script).toContain("process.execPath");
    expect(script).toContain("shell: false");
    expect(script).not.toMatch(/spawn\("node", \[standaloneServer\][\s\S]*shell: process\.platform === "win32"/);
  });
});
