import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { copyBackupToSecondary, sha256File } from "@/lib/services/backup";

describe("copyBackupToSecondary", () => {
  let localDir: string;
  let secondaryDir: string;
  let previous: string | undefined;

  beforeEach(async () => {
    localDir = await mkdtemp(path.join(tmpdir(), "planner-bak-local-"));
    secondaryDir = await mkdtemp(path.join(tmpdir(), "planner-bak-sec-"));
    previous = process.env.BACKUP_SECONDARY_PATH;
  });

  afterEach(async () => {
    if (previous === undefined) delete process.env.BACKUP_SECONDARY_PATH;
    else process.env.BACKUP_SECONDARY_PATH = previous;
    await rm(localDir, { recursive: true, force: true });
    await rm(secondaryDir, { recursive: true, force: true });
  });

  it("skip se BACKUP_SECONDARY_PATH non configurato", async () => {
    delete process.env.BACKUP_SECONDARY_PATH;
    const local = path.join(localDir, "planner-test.db");
    await writeFile(local, "demo-db");
    const hash = await sha256File(local);
    const result = await copyBackupToSecondary(local, "planner-test.db", hash);
    expect(result.status).toBe("SKIPPED");
  });

  it("copia e verifica SHA256 su destinazione secondaria", async () => {
    process.env.BACKUP_SECONDARY_PATH = secondaryDir;
    const local = path.join(localDir, "planner-ok.db");
    await writeFile(local, Buffer.from("sqlite-bytes-ok"));
    const hash = await sha256File(local);
    const result = await copyBackupToSecondary(local, "planner-ok.db", hash);
    expect(result.status).toBe("OK");
    if (result.status !== "OK") return;
    const copied = await readFile(result.secondaryPath);
    expect(
      createHash("sha256").update(copied).digest("hex"),
    ).toBe(hash);
  });

  it("fallisce senza rompere il chiamante se destinazione invalida", async () => {
    process.env.BACKUP_SECONDARY_PATH = path.join(
      secondaryDir,
      "no-such",
      "nested-missing-drive-sim",
    );
    // Su Windows un percorso su volume inesistente fallisce; usiamo un file
    // come "directory" per forzare errore di mkdir/copy.
    const blocker = path.join(secondaryDir, "blocker-file");
    await writeFile(blocker, "not-a-dir");
    process.env.BACKUP_SECONDARY_PATH = blocker;
    const local = path.join(localDir, "planner-fail.db");
    await writeFile(local, "x");
    const hash = await sha256File(local);
    const result = await copyBackupToSecondary(local, "planner-fail.db", hash);
    expect(result.status).toBe("FAILED");
  });
});
