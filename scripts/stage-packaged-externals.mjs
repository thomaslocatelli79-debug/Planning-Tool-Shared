/**
 * Materializza gli alias esterni generati da Next/Turbopack dentro il backend
 * desktop. Il nome (pacchetto + hash) non è stabile: si scopre dai collegamenti
 * in `.next/node_modules` e dai require del server compilato.
 *
 * Non lascia junction/symlink verso il node_modules di sviluppo.
 */
import { builtinModules, createRequire } from "node:module";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  unlinkSync,
} from "node:fs";
import path from "node:path";

const BUILTINS = new Set(builtinModules);

function isInside(child, parent) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function isLink(absPath) {
  try {
    return lstatSync(absPath).isSymbolicLink();
  } catch {
    return false;
  }
}

function removeLinkOnly(linkPath) {
  if (!isLink(linkPath)) {
    throw new Error(`Atteso un collegamento, trovato un percorso reale: ${linkPath}`);
  }
  unlinkSync(linkPath);
}

function readPackageJson(pkgDir) {
  const pkgPath = path.join(pkgDir, "package.json");
  if (!existsSync(pkgPath)) return null;
  return JSON.parse(readFileSync(pkgPath, "utf8"));
}

function packageDirForName(nodeModulesDir, packageName) {
  return path.join(nodeModulesDir, ...packageName.split("/"));
}

function findPackageRoot(resolvedFile, packageName) {
  let dir = path.dirname(resolvedFile);
  let nearest = null;
  while (true) {
    const pkgPath = path.join(dir, "package.json");
    if (existsSync(pkgPath)) {
      nearest ??= dir;
      try {
        const json = JSON.parse(readFileSync(pkgPath, "utf8"));
        if (json.name === packageName) return dir;
      } catch {
        /* package.json illeggibile: si continua a salire */
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  if (nearest) return nearest;
  throw new Error(
    `Pacchetto ${packageName} non trovato a partire da ${resolvedFile}`,
  );
}

function tryResolve(fromPackageJson, packageName) {
  try {
    const req = createRequire(fromPackageJson);
    return req.resolve(packageName);
  } catch {
    return null;
  }
}

function copyDereferenced(fromDir, toDir) {
  mkdirSync(path.dirname(toDir), { recursive: true });
  const staging = `${toDir}.staging-${process.pid}-${Math.random().toString(16).slice(2)}`;
  cpSync(fromDir, staging, { recursive: true, dereference: true, force: true });
  if (existsSync(toDir)) {
    if (isLink(toDir)) removeLinkOnly(toDir);
    else rmSync(toDir, { recursive: true, force: true });
  }
  renameSync(staging, toDir);
}

function listAliasLinks(aliasesDir, scopePrefix = "") {
  if (!existsSync(aliasesDir)) return [];
  const links = [];
  for (const ent of readdirSync(aliasesDir, { withFileTypes: true })) {
    if (ent.name.startsWith(".")) continue;
    const full = path.join(aliasesDir, ent.name);
    const alias = scopePrefix ? `${scopePrefix}/${ent.name}` : ent.name;
    if (isLink(full)) {
      links.push({ linkPath: full, alias });
      continue;
    }
    if (ent.isDirectory() && ent.name.startsWith("@") && !scopePrefix) {
      links.push(...listAliasLinks(full, ent.name));
    }
  }
  return links;
}

function ensureProductionDependencies(packageDir, backendRoot, seen, resolveFromDir) {
  const sourceDir = resolveFromDir ?? packageDir;
  const pkg = readPackageJson(sourceDir);
  if (!pkg) {
    throw new Error(`package.json mancante in ${sourceDir}`);
  }
  const fromPkg = path.join(sourceDir, "package.json");
  const required = Object.keys(pkg.dependencies ?? {});
  const optional = Object.keys(pkg.optionalDependencies ?? {});
  const nodeModulesDir = path.join(backendRoot, "node_modules");

  for (const name of required) {
    stageOneDependency(name, fromPkg, nodeModulesDir, backendRoot, seen, true);
  }
  for (const name of optional) {
    stageOneDependency(name, fromPkg, nodeModulesDir, backendRoot, seen, false);
  }
}

function stageOneDependency(name, fromPkg, nodeModulesDir, backendRoot, seen, required) {
  if (seen.has(name)) return;
  const resolved = tryResolve(fromPkg, name);
  if (!resolved) {
    if (!required) return;
    throw new Error(
      `Dipendenza richiesta assente nel runtime pacchettizzato: ${name} (da ${fromPkg})`,
    );
  }
  const sourceDir = findPackageRoot(resolved, name);
  if (!readPackageJson(sourceDir)) {
    throw new Error(`Dipendenza senza package.json: ${name} -> ${sourceDir}`);
  }
  seen.add(name);
  const dest = packageDirForName(nodeModulesDir, name);
  const packaged =
    existsSync(dest) && !isLink(dest) && isInside(realpathSync(dest), backendRoot);
  if (!packaged) {
    copyDereferenced(sourceDir, dest);
  }
  ensureProductionDependencies(dest, backendRoot, seen, sourceDir);
}

function walkServerJs(backendRoot) {
  const files = [];
  const serverJs = path.join(backendRoot, "server.js");
  if (existsSync(serverJs)) files.push(serverJs);
  const serverDir = path.join(backendRoot, ".next", "server");
  if (!existsSync(serverDir)) return files;
  const stack = [serverDir];
  while (stack.length) {
    const dir = stack.pop();
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === "node_modules") continue;
        stack.push(full);
      } else if (ent.name.endsWith(".js")) {
        files.push(full);
      }
    }
  }
  return files;
}

const SPECIFIER_PATTERNS = [/require\(\s*["']([^"']+)["']\s*\)/g];

export function collectExternalSpecifiers(backendRoot) {
  const found = [];
  const seen = new Set();
  for (const file of walkServerJs(backendRoot)) {
    const text = stripComments(readFileSync(file, "utf8"));
    for (const pattern of SPECIFIER_PATTERNS) {
      pattern.lastIndex = 0;
      for (const match of text.matchAll(pattern)) {
        const specifier = match[1];
        if (!specifier || specifier.startsWith(".") || isBuiltin(specifier)) continue;
        const key = `${file}\0${specifier}`;
        if (seen.has(key)) continue;
        seen.add(key);
        found.push({ specifier, fromFile: file });
      }
    }
  }
  return found;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");
}

function isBuiltin(specifier) {
  if (specifier.startsWith("node:")) return true;
  return BUILTINS.has(specifier);
}

function packageNameOf(specifier) {
  const parts = specifier.split("/");
  if (specifier.startsWith("@")) return parts.slice(0, 2).join("/");
  return parts[0] ?? specifier;
}

export function resolveInside(backendRoot, fromFile, specifier) {
  if (isBuiltin(specifier)) return { builtin: true, resolved: null };
  if (specifier.startsWith(".")) {
    const abs = path.resolve(path.dirname(fromFile), specifier);
    if (!isInside(abs, backendRoot)) {
      throw new Error(`Require relativo fuori dal runtime: ${specifier} da ${fromFile}`);
    }
    return { builtin: false, resolved: abs };
  }
  const packageName = packageNameOf(specifier);
  let dir = path.dirname(fromFile);
  const root = path.resolve(backendRoot);
  while (true) {
    const candidate = packageDirForName(path.join(dir, "node_modules"), packageName);
    if (existsSync(candidate)) {
      if (isLink(candidate)) {
        let real;
        try {
          real = realpathSync(candidate);
        } catch (error) {
          throw new Error(
            `Alias esterno non risolto: ${packageName} (${error instanceof Error ? error.message : error})`,
          );
        }
        if (!isInside(real, backendRoot)) {
          throw new Error(
            `Alias esterno punta fuori dal runtime pacchettizzato: ${packageName} -> ${real}`,
          );
        }
      }
      return { builtin: false, resolved: candidate };
    }
    if (path.resolve(dir) === root) break;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(
    `Modulo esterno assente nel runtime pacchettizzato: ${specifier} (da ${path.relative(backendRoot, fromFile)})`,
  );
}

export function assertNoExternalLinks(backendRoot) {
  const dirs = [
    path.join(backendRoot, ".next", "node_modules"),
    path.join(backendRoot, "node_modules"),
  ];
  for (const dir of dirs) {
    for (const full of topLevelPackages(dir)) {
      if (!isLink(full)) continue;
      let real;
      try {
        real = realpathSync(full);
      } catch (error) {
        throw new Error(
          `Collegamento non risolto nel runtime: ${path.relative(backendRoot, full)} (${error instanceof Error ? error.message : error})`,
        );
      }
      if (!isInside(real, backendRoot)) {
        throw new Error(
          `Collegamento verso un percorso di sviluppo: ${path.relative(backendRoot, full)} -> ${real}`,
        );
      }
    }
  }
}

function topLevelPackages(nodeModulesDir) {
  if (!existsSync(nodeModulesDir)) return [];
  const out = [];
  for (const ent of readdirSync(nodeModulesDir, { withFileTypes: true })) {
    if (ent.name.startsWith(".")) continue;
    const full = path.join(nodeModulesDir, ent.name);
    if (ent.name.startsWith("@")) {
      if (!ent.isDirectory() && !ent.isSymbolicLink()) continue;
      for (const child of readdirSync(full, { withFileTypes: true })) {
        out.push(path.join(full, child.name));
      }
      continue;
    }
    out.push(full);
  }
  return out;
}

export function auditPackagedRequires(backendRoot) {
  assertNoExternalLinks(backendRoot);
  const specifiers = collectExternalSpecifiers(backendRoot);
  for (const entry of specifiers) {
    resolveInside(backendRoot, entry.fromFile, entry.specifier);
  }
  const aliasesDir = path.join(backendRoot, ".next", "node_modules");
  for (const { linkPath, alias } of listAliasLinks(aliasesDir)) {
    if (isLink(linkPath)) {
      throw new Error(`Alias esterno ancora un collegamento: ${alias}`);
    }
  }
  if (existsSync(aliasesDir)) {
    for (const aliasDir of topLevelPackages(aliasesDir)) {
      if (isLink(aliasDir)) continue;
      const pkg = readPackageJson(aliasDir);
      if (!pkg) {
        throw new Error(
          `Alias esterno senza package.json: ${path.relative(aliasesDir, aliasDir)}`,
        );
      }
      for (const dep of Object.keys(pkg.dependencies ?? {})) {
        resolveInside(backendRoot, path.join(aliasDir, "package.json"), dep);
      }
    }
  }
  return specifiers;
}

/**
 * Sostituisce i junction/symlink di `.next/node_modules` con copie reali e
 * copia le dipendenze di produzione mancanti in `node_modules` del backend.
 */
export function materializeExternalAliases(backendRoot) {
  const aliasesDir = path.join(backendRoot, ".next", "node_modules");
  const links = listAliasLinks(aliasesDir);
  const planned = [];
  for (const { linkPath, alias } of links) {
    let target;
    try {
      target = realpathSync(linkPath);
    } catch (error) {
      throw new Error(
        `Alias esterno non risolto: ${alias} (${error instanceof Error ? error.message : error})`,
      );
    }
    if (!readPackageJson(target)) {
      throw new Error(`Alias esterno senza package.json: ${alias}`);
    }
    if (!isInside(target, backendRoot)) {
      planned.push({ linkPath, alias, target });
    }
  }
  const seen = new Set();
  for (const item of planned) {
    copyDereferenced(item.target, item.linkPath);
    ensureProductionDependencies(item.linkPath, backendRoot, seen, item.target);
    console.info(
      `[desktop] Alias esterno materializzato: ${item.alias} (${readPackageJson(item.linkPath)?.name ?? "sconosciuto"})`,
    );
  }
  return auditPackagedRequires(backendRoot);
}
