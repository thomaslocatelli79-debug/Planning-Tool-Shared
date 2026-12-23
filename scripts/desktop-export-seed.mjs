import { writeFileSync } from "node:fs";
import path from "node:path";
import { SETTING_DEFINITIONS } from "../src/lib/domain/settings.ts";
import { DEFAULT_CONFIG_CATALOGS } from "../src/lib/domain/config-catalog.ts";

const dest = process.argv[2];
if (!dest) {
  throw new Error("Uso: tsx scripts/desktop-export-seed.mjs <output.json>");
}
const payload = {
  settings: SETTING_DEFINITIONS,
  catalogs: DEFAULT_CONFIG_CATALOGS,
};
writeFileSync(path.resolve(dest), `${JSON.stringify(payload)}\n`, "utf8");
console.info(`Seed catalog scritto: ${dest}`);
