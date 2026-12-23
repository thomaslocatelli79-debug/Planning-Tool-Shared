/**
 * Hash dei file sorgente rilevanti per decidere se ritestare prima dell'avvio.
 */
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const outPath = join(root, "logs", "pilot-source.hash");

const ROOT_FILES = ["package.json", "package-lock.json", "prisma/schema.prisma"];

function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next" || name === "data") continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx|js|mjs|json|prisma)$/.test(name)) acc.push(full);
  }
  return acc;
}

async function fileHash(path) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(path);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

async function main() {
  const files = [
    ...ROOT_FILES.map((f) => join(root, f)).filter((f) => existsSync(f)),
    ...walk(join(root, "src")),
    ...walk(join(root, "prisma")),
    ...walk(join(root, "tests")),
    ...walk(join(root, "scripts")),
  ].sort();

  const master = createHash("sha256");
  for (const file of files) {
    const h = await fileHash(file);
    master.update(relative(root, file).replace(/\\/g, "/"));
    master.update(":");
    master.update(h);
    master.update("\n");
  }
  const digest = master.digest("hex");
  writeFileSync(outPath, digest, "utf8");
  process.stdout.write(digest);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
