/**
 * Prova il renderer PDF solo con i file che finiscono nel backend Windows.
 * Il processo figlio non può risolvere i moduli dal node_modules del repository.
 */
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  materializeExternalAliases,
  resolveInside,
} from "./stage-packaged-externals.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = path.join(repoRoot, ".next", "standalone");
const devNodeModules = path.join(repoRoot, "node_modules");

const RUNNER = `
const { createRequire } = require("node:module");
const fs = require("node:fs");
const path = require("node:path");

const specifier = process.argv[2];
const fromFile = process.argv[3];
const output = process.argv[4];
const productName = process.argv[5];
const forbidden = path.resolve(process.argv[6]);
const isolatedRoot = path.resolve(process.argv[7]);

function inside(child, parent) {
  const rel = path.relative(parent, path.resolve(child));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

(async () => {
  const req = createRequire(fromFile);
  const resolved = path.resolve(req.resolve(specifier));
  if (inside(resolved, forbidden) || !inside(resolved, isolatedRoot)) {
    console.error("RESOLVED_OUTSIDE " + resolved);
    process.exit(2);
  }
  console.info("RESOLVED " + resolved);
  const loaded = req(specifier);
  const PDFDocument = loaded.default || loaded;
  const header = productName.toUpperCase();
  const buf = await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      compress: false,
      info: { Title: "Scheda Operativa", Author: productName, Subject: header },
    });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.fontSize(16).font("Helvetica-Bold").text(header, { align: "left" });
    doc.fontSize(14).text("SCHEDA OPERATIVA");
    doc.moveDown(0.5);
    doc.fontSize(10).font("Helvetica");
    doc.text("Commessa sintetica");
    doc.text("Cliente sintetico");
    doc.moveDown(0.8);
    doc.font("Helvetica-Bold").fontSize(11).text("Cantiere");
    doc.moveDown(0.2);
    doc.font("Helvetica").fontSize(10).text("Via di prova 1", { width: 500 });
    doc.end();
  });
  fs.writeFileSync(output, buf);
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
`;

function isInside(child, parent) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function readPackagedProductName(backendRoot) {
  const stack = [path.join(backendRoot, ".next", "server")];
  const marker =
    /let \w+="([^"]+)",\w+=\w+\.toUpperCase\(\);[\s\S]{0,220}PRODUCT_NAME_DOCUMENT_HEADER/;
  while (stack.length) {
    const dir = stack.pop();
    if (!dir || !existsSync(dir)) continue;
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name !== "node_modules") stack.push(full);
        continue;
      }
      if (!ent.name.endsWith(".js")) continue;
      const match = marker.exec(readFileSync(full, "utf8"));
      if (match?.[1]) return match[1];
    }
  }
  throw new Error("Branding Planning Tool assente dal server pacchettizzato.");
}

function findPdfkitAlias(backendRoot, specifiers) {
  for (const entry of specifiers) {
    const hit = resolveInside(backendRoot, entry.fromFile, entry.specifier);
    if (!hit.resolved || !existsSync(path.join(hit.resolved, "package.json"))) continue;
    const pkg = JSON.parse(readFileSync(path.join(hit.resolved, "package.json"), "utf8"));
    if (pkg.name !== "pdfkit") continue;
    const source = readFileSync(entry.fromFile, "utf8");
    if (!source.includes("Helvetica-Bold") || !source.includes("SCHEDA OPERATIVA")) continue;
    return { specifier: entry.specifier, fromFile: entry.fromFile, packageDir: hit.resolved };
  }
  throw new Error("Il server pacchettizzato non referenzia il renderer pdfkit.");
}

function safeRemove(dir) {
  const target = path.resolve(dir);
  if (!isInside(target, tmpdir())) {
    throw new Error(`Rifiuto di cancellare fuori dalla cartella temporanea: ${target}`);
  }
  if (isInside(target, repoRoot) || path.resolve(target) === path.resolve(repoRoot)) {
    throw new Error(`Rifiuto di cancellare un percorso del repository: ${target}`);
  }
  rmSync(target, { recursive: true, force: true });
}

if (!existsSync(path.join(standalone, "server.js"))) {
  console.error("Manca .next/standalone. Eseguire npm run build prima di verify:packaged-pdf.");
  process.exit(1);
}

const isolated = mkdtempSync(path.join(tmpdir(), "pms-isolated-pdf-"));
let exitCode = 0;
try {
  if (isInside(isolated, repoRoot)) {
    throw new Error("La prova isolata è finita dentro il repository.");
  }
  console.info("[desktop] Copio lo standalone in un runtime isolato...");
  cpSync(standalone, isolated, { recursive: true, force: true });
  const specifiers = materializeExternalAliases(isolated);
  const productName = readPackagedProductName(isolated);
  if (productName !== "Planning Tool") {
    throw new Error(`Branding inatteso nel pacchetto: ${productName}`);
  }
  const pdf = findPdfkitAlias(isolated, specifiers);
  const afm = path.join(pdf.packageDir, "js", "data", "Helvetica-Bold.afm");
  if (!existsSync(afm)) {
    throw new Error(`AFM Helvetica-Bold assente accanto al pdfkit pacchettizzato: ${afm}`);
  }

  const runner = path.join(isolated, "isolated-pdf-runner.cjs");
  const output = path.join(isolated, "probe.pdf");
  writeFileSync(runner, RUNNER, "utf8");
  const env = { ...process.env };
  delete env.NODE_PATH;
  delete env.NODE_OPTIONS;
  const child = spawnSync(
    process.execPath,
    [runner, pdf.specifier, pdf.fromFile, output, productName, devNodeModules, isolated],
    { cwd: isolated, env, encoding: "utf8" },
  );
  if (child.stdout) process.stdout.write(child.stdout);
  if (child.stderr) process.stderr.write(child.stderr);
  if (child.status !== 0) {
    throw new Error(`Runtime PDF isolato fallito (${child.status ?? "segnale"}).`);
  }
  const buf = readFileSync(output);
  if (!buf.subarray(0, 5).toString("latin1").startsWith("%PDF")) {
    throw new Error("Il buffer PDF non inizia con %PDF.");
  }
  if (buf.length < 800) {
    throw new Error(`PDF vuoto o troppo piccolo (${buf.length} byte).`);
  }
  const latin = buf.toString("latin1");
  if (!latin.includes("%%EOF") || !latin.includes("/Type /Catalog")) {
    throw new Error("Struttura PDF incompleta.");
  }
  const header = productName.toUpperCase();
  if (!latin.includes(productName) || !latin.includes(header)) {
    throw new Error("Il PDF isolato non contiene il branding nel dizionario info.");
  }
  if (!latin.includes("Scheda Operativa")) {
    throw new Error("Il PDF isolato non contiene il titolo della scheda.");
  }
  if (!latin.includes("/BaseFont /Helvetica-Bold")) {
    throw new Error("Il PDF isolato non incorpora Helvetica-Bold.");
  }
  if (!latin.toUpperCase().includes("5343484544")) {
    throw new Error("Il flusso di contenuto non contiene il titolo SCHEDA.");
  }
  console.info(`[desktop] PDF isolato ok: ${buf.length} byte, alias ${pdf.specifier}`);
} catch (error) {
  exitCode = 1;
  console.error(error instanceof Error ? error.message : error);
} finally {
  try {
    safeRemove(isolated);
  } catch (error) {
    exitCode = 1;
    console.error(error instanceof Error ? error.message : error);
  }
}
process.exit(exitCode);
