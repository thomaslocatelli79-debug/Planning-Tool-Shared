/**
 * Import una tantum di un SQLite esistente nel DB packaged.
 * Non sovrascrive mai %LOCALAPPDATA%\PlanningTool\data\planner.db se già presente.
 *
 * Uso:
 *   node scripts/import-legacy-db.mjs "D:\\backup\\planner.db"
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const destRoot = path.join(
  process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Local"),
  "PlanningTool",
);
const dest = path.join(destRoot, "data", "planner.db");
const source = process.argv[2]?.trim();

if (!source) {
  console.error("Uso: node scripts/import-legacy-db.mjs <percorso-planner.db>");
  console.error("Non hardcodare il path della repo. Il file sorgente va passato esplicitamente.");
  process.exit(1);
}

if (existsSync(dest) && statSync(dest).size > 0) {
  console.error(`Rifiuto: il DB packaged esiste già:\n${dest}\nNon verrà sovrascritto.`);
  process.exit(2);
}

if (!existsSync(source)) {
  console.error(`Sorgente assente: ${source}`);
  process.exit(1);
}

const header = readFileSync(source).subarray(0, 16).toString("utf8");
if (!header.startsWith("SQLite format 3")) {
  console.error("Il file sorgente non sembra un database SQLite valido.");
  process.exit(1);
}

mkdirSync(path.dirname(dest), { recursive: true });
copyFileSync(source, dest);
for (const suffix of ["-wal", "-shm"]) {
  if (existsSync(`${source}${suffix}`)) copyFileSync(`${source}${suffix}`, `${dest}${suffix}`);
}
mkdirSync(path.join(destRoot, "config"), { recursive: true });
writeFileSync(
  path.join(destRoot, "config", "legacy-import.json"),
  `${JSON.stringify({ source, dest, importedAt: new Date().toISOString() }, null, 2)}\n`,
);
console.info(`Importato:\n  da ${source}\n  a ${dest}`);
