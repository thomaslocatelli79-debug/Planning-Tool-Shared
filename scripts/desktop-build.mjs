/**
 * Build installer Windows Planning Tool (Tauri 2 + NSIS).
 * Copia l'artefatto in dist-desktop/PlanningTool-Setup.exe
 */
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { prepareDesktopResources } from "./desktop-prepare.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(root, "dist-desktop");

function run(command, args, retries = 1) {
  let lastError = null;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    const result = spawnSync(command, args, {
      cwd: root,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: {
        ...process.env,
        CARGO_TARGET_DIR: path.join(root, "src-tauri", "target"),
      },
    });
    if (result.status === 0) return;
    lastError = new Error(`${command} ${args.join(" ")} failed (${result.status})`);
    if (attempt < retries) {
      console.warn(`[desktop] Tentativo ${attempt} fallito, riprovo tra 12s (file in uso / NSIS)...`);
      spawnSync("powershell", ["-NoProfile", "-Command", "Start-Sleep -Seconds 12"], {
        stdio: "ignore",
        shell: true,
      });
    }
  }
  throw lastError;
}

function findSetupExe(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) findSetupExe(full, acc);
    else if (name.toLowerCase().endsWith(".exe") && /setup|nsis/i.test(name)) {
      acc.push(full);
    } else if (name.toLowerCase().endsWith("-setup.exe")) {
      acc.push(full);
    }
  }
  return acc;
}

if (!process.argv.includes("--skip-prepare")) {
  prepareDesktopResources({ skipBuild: process.argv.includes("--skip-web-build") });
} else {
  console.info("[desktop] Prepare saltato (--skip-prepare)");
}

console.info("[desktop] Tauri build NSIS...");
run("npx", ["tauri", "build", "--bundles", "nsis"], 3);

mkdirSync(distDir, { recursive: true });
const bundleDir = path.join(root, "src-tauri", "target", "release", "bundle");
const nsisDir = path.join(bundleDir, "nsis");
const candidates = [
  ...findSetupExe(nsisDir),
  ...findSetupExe(bundleDir),
].filter((file) => !file.toLowerCase().includes("uninstall"));

if (candidates.length === 0) {
  throw new Error(`Installer NSIS non trovato in ${bundleDir}`);
}

candidates.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
const source = candidates[0];
const dest = path.join(distDir, "PlanningTool-Setup.exe");
cpSync(source, dest, { force: true });
const bytes = statSync(dest).size;
writeFileSync(
  path.join(distDir, "INSTALLER.txt"),
  [
    "Planning Tool — installer utente",
    "",
    `File: ${dest}`,
    `Origine Tauri: ${source}`,
    `Dimensione: ${bytes} byte (${(bytes / (1024 * 1024)).toFixed(1)} MB)`,
    "Code signing: non firmato (nessun certificato di firma presente).",
    "Windows SmartScreen puo' mostrare un avviso.",
    "",
  ].join("\n"),
  "utf8",
);
console.info(`[desktop] Installer utente: ${dest}`);
console.info(`[desktop] Dimensione: ${(bytes / (1024 * 1024)).toFixed(1)} MB`);
