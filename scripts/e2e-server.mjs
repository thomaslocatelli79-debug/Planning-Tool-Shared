/**
 * Avvio del server per i test end-to-end.
 *
 * Usa un database separato (data/e2e.db) cosi' i test non toccano mai i dati
 * reali. Ad ogni esecuzione il database viene ricreato e riempito con il seed
 * dimostrativo, in modo che i test partano sempre dallo stesso stato.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const port = process.env.E2E_PORT ?? "3100";
const dbFile = path.join(root, "data", "e2e.db");

const env = {
  ...process.env,
  DATABASE_URL: "file:../data/e2e.db",
  SESSION_SECRET: "segreto-solo-per-i-test-end-to-end-planning-tool",
  PORT: port,
  HOSTNAME: "127.0.0.1",
  NODE_ENV: "production",
  TZ: process.env.TZ ?? "Europe/Rome",
};

function run(command, args, label) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env,
    cwd: root,
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    console.error(`[e2e] ${label} non riuscito.`);
    process.exit(result.status ?? 1);
  }
}

mkdirSync(path.join(root, "data"), { recursive: true });

// Database pulito ad ogni giro: i test verificano anche i dati dimostrativi.
for (const suffix of ["", "-journal", "-wal", "-shm"]) {
  const file = `${dbFile}${suffix}`;
  if (existsSync(file)) rmSync(file, { force: true });
}

console.log("[e2e] Preparazione del database di test...");
run("npx", ["prisma", "migrate", "deploy"], "Migrazione del database di test");
run("npx", ["tsx", "prisma/seed-demo.ts"], "Seed dimostrativo del database di test");

if (!existsSync(path.join(root, ".next", "BUILD_ID")) && !existsSync(path.join(root, ".next", "standalone", "server.js"))) {
  console.log("[e2e] Build di produzione mancante: la creo ora...");
  run("npm", ["run", "build"], "Build di produzione");
}

console.log(`[e2e] Avvio dell'applicazione sulla porta ${port}...`);
const standaloneServer = path.join(root, ".next", "standalone", "server.js");
// Do not use shell:true here. Windows splits repository paths that contain spaces.
const server = existsSync(standaloneServer)
  ? spawn(process.execPath, [standaloneServer], {
      stdio: "inherit",
      env,
      cwd: root,
      shell: false,
    })
  : spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["next", "start", "-H", "127.0.0.1", "-p", port], {
      stdio: "inherit",
      env,
      cwd: root,
      shell: false,
    });

const stop = () => {
  if (!server.killed) server.kill();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);

server.on("exit", (code) => process.exit(code ?? 0));
