import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertNoExternalLinks,
  auditPackagedRequires,
  materializeExternalAliases,
  resolveInside,
} from "../../scripts/stage-packaged-externals.mjs";

function hex() {
  return Math.random().toString(16).slice(2, 10).padEnd(8, "a");
}

function writePackage(dir, name, dependencies = {}) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name, version: "1.0.0", main: "index.js", dependencies }),
  );
  writeFileSync(
    path.join(dir, "index.js"),
    `module.exports = { name: ${JSON.stringify(name)} };\n`,
  );
}

function linkAlias(aliasesDir, alias, target) {
  mkdirSync(aliasesDir, { recursive: true });
  symlinkSync(target, path.join(aliasesDir, alias), "junction");
}

describe("LOCAL FIX 01-H.1 — alias esterni del backend pacchettizzato", () => {
  it("materializza un alias generato e le sue dipendenze dentro il runtime", () => {
    const root = mkdtempSync(path.join(tmpdir(), "pms-ext-"));
    const outside = path.join(root, "dev-modules");
    const backend = path.join(root, "backend");
    const alias = `widget-${hex()}`;
    try {
      writePackage(path.join(outside, "leftpad"), "leftpad");
      writePackage(path.join(outside, "widget"), "widget", { leftpad: "1.0.0" });
      const widgetDir = path.join(outside, "widget");
      const nodeModules = path.join(widgetDir, "node_modules");
      mkdirSync(nodeModules, { recursive: true });
      symlinkSync(path.join(outside, "leftpad"), path.join(nodeModules, "leftpad"), "junction");

      linkAlias(path.join(backend, ".next", "node_modules"), alias, widgetDir);
      const chunk = path.join(backend, ".next", "server", "chunks", "app.js");
      mkdirSync(path.dirname(chunk), { recursive: true });
      writeFileSync(chunk, `require(${JSON.stringify(alias)});\n`);

      materializeExternalAliases(backend);

      const aliasDir = path.join(backend, ".next", "node_modules", alias);
      expect(readFileSync(path.join(aliasDir, "package.json"), "utf8")).toContain("widget");
      expect(() => resolveInside(backend, chunk, alias)).not.toThrow();
      const dep = resolveInside(
        backend,
        path.join(aliasDir, "package.json"),
        "leftpad",
      );
      expect(dep.resolved && dep.resolved.includes(`${path.sep}backend${path.sep}`)).toBe(true);
      expect(assertNoExternalLinks(backend)).toBeUndefined();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("rifiuta un alias il cui bersaglio non esiste", () => {
    const root = mkdtempSync(path.join(tmpdir(), "pms-ext-miss-"));
    const backend = path.join(root, "backend");
    const target = path.join(root, "gone");
    const alias = `widget-${hex()}`;
    try {
      writePackage(target, "widget");
      linkAlias(path.join(backend, ".next", "node_modules"), alias, target);
      rmSync(target, { recursive: true, force: true });
      expect(() => materializeExternalAliases(backend)).toThrow(/non risolto/i);
    } finally {
      const link = path.join(backend, ".next", "node_modules", alias);
      try {
        execFileSync("cmd", ["/c", "rmdir", link], { stdio: "ignore" });
      } catch {
        /* il collegamento può essere già assente */
      }
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("fallisce se il server compilato referenzia un alias assente", () => {
    const root = mkdtempSync(path.join(tmpdir(), "pms-ext-ref-"));
    const backend = path.join(root, "backend");
    const alias = `ghost-${hex()}`;
    try {
      const chunk = path.join(backend, ".next", "server", "chunks", "app.js");
      mkdirSync(path.dirname(chunk), { recursive: true });
      writeFileSync(chunk, `require(${JSON.stringify(alias)});\n`);
      expect(() => auditPackagedRequires(backend)).toThrow(new RegExp(alias));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("segnala un collegamento che esce dal runtime", () => {
    const root = mkdtempSync(path.join(tmpdir(), "pms-ext-out-"));
    const outside = path.join(root, "dev-modules", "widget");
    const backend = path.join(root, "backend");
    const alias = `widget-${hex()}`;
    try {
      writePackage(outside, "widget");
      linkAlias(path.join(backend, ".next", "node_modules"), alias, outside);
      expect(() => assertNoExternalLinks(backend)).toThrow(/percorso di sviluppo/i);
    } finally {
      const link = path.join(backend, ".next", "node_modules", alias);
      try {
        execFileSync("cmd", ["/c", "rmdir", link], { stdio: "ignore" });
      } catch {
        /* collegamento già rimosso */
      }
      rmSync(root, { recursive: true, force: true });
    }
  });
});
