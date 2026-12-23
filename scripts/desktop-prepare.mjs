/**
 * Prepara le risorse Tauri: Next standalone + Node.exe + prisma/migrations.
 * Non tocca il database operativo.
 */
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { materializeExternalAliases } from "./stage-packaged-externals.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const resources = path.join(root, "src-tauri", "resources");
const backendDest = path.join(resources, "backend");

function run(command, args, extraEnv = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, ...extraEnv },
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed (${result.status})`);
  }
}

function copyDir(from, to) {
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true, force: true });
}

export function prepareDesktopResources({ skipBuild = false } = {}) {
  if (!skipBuild) {
    console.info("[desktop] Build Next standalone...");
    run("npm", ["run", "build"]);
  }

  const standalone = path.join(root, ".next", "standalone");
  const serverJs = path.join(standalone, "server.js");
  if (!existsSync(serverJs)) {
    throw new Error(
      "Next standalone mancante (.next/standalone/server.js). Verificare output: 'standalone' in next.config.ts.",
    );
  }

  if (existsSync(backendDest)) {
    let removed = false;
    try {
      rmSync(backendDest, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 });
      removed = !existsSync(backendDest);
    } catch {
      removed = false;
    }
    if (!removed && process.platform === "win32") {
      const result = spawnSync("cmd", ["/c", "rmdir", "/s", "/q", backendDest], {
        stdio: "inherit",
        windowsHide: true,
      });
      removed = result.status === 0 && !existsSync(backendDest);
    }
    if (!removed && existsSync(backendDest)) {
      const stale = `${backendDest}.stale-${Date.now()}`;
      try {
        renameSync(backendDest, stale);
        console.warn(`[desktop] backend locked, rinominato in ${stale}`);
      } catch (error) {
        throw new Error(
          `Impossibile sostituire src-tauri/resources/backend (cartella in uso). Chiudere Planning Tool e riprovare. Dettaglio: ${error}`,
        );
      }
    }
  }
  mkdirSync(resources, { recursive: true });
  copyDir(standalone, backendDest);

  const staticSrc = path.join(root, ".next", "static");
  const staticDest = path.join(backendDest, ".next", "static");
  if (!existsSync(staticSrc)) {
    throw new Error("Cartella .next/static mancante.");
  }
  copyDir(staticSrc, staticDest);

  const publicSrc = path.join(root, "public");
  if (existsSync(publicSrc)) {
    copyDir(publicSrc, path.join(backendDest, "public"));
  }

  copyDir(path.join(root, "prisma", "migrations"), path.join(backendDest, "prisma", "migrations"));
  cpSync(
    path.join(root, "prisma", "schema.prisma"),
    path.join(backendDest, "prisma", "schema.prisma"),
    { force: true },
  );

  run("npx", [
    "tsx",
    "scripts/desktop-export-seed.mjs",
    path.join(backendDest, "desktop-seed.json"),
  ]);

  cpSync(
    path.join(root, "scripts", "desktop-backend.mjs"),
    path.join(resources, "desktop-backend.mjs"),
    { force: true },
  );

  const nodeSrc = process.execPath;
  const nodeDest = path.join(resources, "planning-node.exe");
  cpSync(nodeSrc, nodeDest, { force: true });

  const buildId = path.join(backendDest, ".next", "BUILD_ID");
  if (!existsSync(buildId)) {
    throw new Error(
      "Bundle standalone incompleto: manca backend/.next/BUILD_ID. Il build Next non è stato copiato correttamente.",
    );
  }
  if (!existsSync(path.join(backendDest, "desktop-seed.json"))) {
    throw new Error("desktop-seed.json mancante nel bundle backend.");
  }

  // pdfkit AFM/font data: Next standalone può omettere i file runtime.
  const pdfkitSrc = path.join(root, "node_modules", "pdfkit");
  const pdfkitDest = path.join(backendDest, "node_modules", "pdfkit");
  if (existsSync(pdfkitSrc)) {
    copyDir(pdfkitSrc, pdfkitDest);
  }
  for (const extra of ["fontkit", "linebreak", "jpeg-exif", "png-js"]) {
    const src = path.join(root, "node_modules", extra);
    if (existsSync(src)) {
      copyDir(src, path.join(backendDest, "node_modules", extra));
    }
  }

  // Turbopack require() usa alias <pacchetto>-<hash> in .next/node_modules.
  // I junction puntano al node_modules di sviluppo e NSIS li esclude.
  materializeExternalAliases(backendDest);

  writeFileSync(
    path.join(resources, "runtime-info.json"),
    `${JSON.stringify(
      {
        node: process.version,
        packedAt: new Date().toISOString(),
        product: "Planning Tool",
        version: "1.0.0",
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  console.info("[desktop] Risorse pronte in src-tauri/resources");
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  prepareDesktopResources({ skipBuild: process.argv.includes("--skip-build") });
}
