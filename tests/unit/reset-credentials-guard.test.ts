import { mkdtempSync, readFileSync, writeFileSync, linkSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  RESET_REFUSED_AMBIGUOUS,
  RESET_REFUSED_MISSING,
  RESET_REFUSED_NOT_SYNTHETIC,
  RESET_REFUSED_OPERATIONAL,
  classifyResetDatabase,
  decideRecoveryRecipient,
  executeCredentialReset,
  planEnvRecoveryLine,
  type ResetDb,
} from "../../scripts/reset-credentials";

const schemaDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "prisma",
);
const tmpDir = os.tmpdir();

function classify(url: string | undefined, extra: { operationalFile?: string; sameFile?: (a: string, b: string) => boolean } = {}) {
  return classifyResetDatabase(url, { schemaDir, tmpDir, ...extra });
}

describe("reset credenziali — database", () => {
  it("rifiuta il database operativo e i percorsi equivalenti prima di ogni scrittura", () => {
    const samples = [
      "file:C:/Users/Esempio/AppData/Local/PlanningTool/data/planner.db",
      "file:C:/Users/Esempio/AppData/Local/OperationalApp/data/planner.db",
      "file:///C:/Users/Esempio/AppData/Local/OperationalApp/data/planner.db",
      "file://localhost/C:/Users/Esempio/AppData/Local/OperationalApp/data/planner.db",
      "file:C:\\Users\\Esempio\\AppData\\Local\\OperationalApp\\data\\planner.db",
      "file:C:/Users/Esempio/AppData/Local/OperationalApp/data/../data/planner.db",
      "file:C:/Users/Esempio/AppData/Local/Other Product/data/planner.db",
    ];
    for (const sample of samples) {
      const decision = classify(sample);
      expect(decision.ok).toBe(false);
      if (!decision.ok) {
        expect(decision.message).toBe(RESET_REFUSED_OPERATIONAL);
        expect(decision.message.includes("Esempio")).toBe(false);
      }
    }
  });

  it("rifiuta una destinazione assente o ambigua", () => {
    const missing = classify(undefined);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.message).toBe(RESET_REFUSED_MISSING);
    for (const sample of ["", "postgresql://db/app", "file:./mia~copia.db", "file://server/share/e2e.db"]) {
      const decision = classify(sample);
      expect(decision.ok).toBe(false);
      if (!decision.ok) {
        expect([RESET_REFUSED_MISSING, RESET_REFUSED_AMBIGUOUS]).toContain(decision.message);
      }
    }
  });

  it("rifiuta il database di sviluppo non marcato come sintetico", () => {
    const decision = classify("file:../data/planner.db");
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.message).toBe(RESET_REFUSED_NOT_SYNTHETIC);
  });

  it("accetta e2e, soak e un file temporaneo isolato", () => {
    expect(classify("file:../data/e2e.db").ok).toBe(true);
    expect(classify("file:../data/soak.db").ok).toBe(true);
    const tempFile = path.join(tmpDir, `planning-reset-${process.pid}.db`);
    expect(classify(`file:${tempFile.replace(/\\/g, "/")}`).ok).toBe(true);
  });

  it("tratta un collegamento allo stesso file operativo come destinazione operativa", () => {
    const dir = mkdtempSync(path.join(tmpDir, "planning-reset-link-"));
    const original = path.join(dir, "planner.db");
    const alias = path.join(dir, "alias.db");
    writeFileSync(original, "");
    linkSync(original, alias);
    try {
      const decision = classify(`file:${alias.replace(/\\/g, "/")}`, {
        operationalFile: original,
        sameFile: () => true,
      });
      expect(decision.ok).toBe(false);
      if (!decision.ok) expect(decision.message).toBe(RESET_REFUSED_OPERATIONAL);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("reset credenziali — destinatario e scritture", () => {
  it("non contiene un indirizzo personale predefinito", () => {
    const source = readFileSync(
      path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "scripts", "reset-credentials.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/@gmail\.com/i);
  });

  it("preserva il destinatario gia configurato e non lo sovrascrive", async () => {
    const db = fakeDb({ setting: "recupero@example.test" });
    const result = await executeCredentialReset(
      db,
      { ADMIN_RECOVERY_EMAIL: "recupero@example.test" },
      { sendMail: async (email) => ({ delivered: "outbox", to: email }), writeReport: () => undefined },
    );
    expect(result.ok).toBe(true);
    expect(db.upserts).toEqual([]);
    expect(db.userWrites).toBe(7);
    expect(
      decideRecoveryRecipient({
        settingValue: "recupero@example.test",
        adminRecoveryEmail: "altro@example.test",
      }).ok,
    ).toBe(false);
  });

  it("usa solo un destinatario esplicito e rifiuta la configurazione mancante senza scritture", async () => {
    const missing = fakeDb({ setting: "" });
    const refused = await executeCredentialReset(missing, {}, {
      sendMail: async () => {
        throw new Error("non deve inviare");
      },
      writeEnv: () => {
        throw new Error("non deve scrivere env");
      },
    });
    expect(refused.ok).toBe(false);
    expect(missing.userWrites).toBe(0);
    expect(missing.upserts).toEqual([]);

    const envText = "DATABASE_URL=\"file:../data/e2e.db\"\n";
    let written = "";
    const created = fakeDb({ setting: "" });
    const accepted = await executeCredentialReset(
      created,
      { ADMIN_RECOVERY_EMAIL: "casella@example.test" },
      {
        readEnv: () => envText,
        writeEnv: (text) => {
          written = text;
        },
        sendMail: async (email) => ({ delivered: "outbox", to: email }),
        writeReport: () => undefined,
      },
    );
    expect(accepted).toEqual({ ok: true, email: "casella@example.test" });
    expect(created.upserts).toEqual(["casella@example.test"]);
    expect(written).toContain('ADMIN_RECOVERY_EMAIL="casella@example.test"');
    expect(planEnvRecoveryLine(written, "casella@example.test")).toBeNull();
  });

  it("annulla un errore prima di applicare scritture parziali", async () => {
    const db = fakeDb({ setting: "", failOnUser: 2 });
    await expect(
      executeCredentialReset(db, { PASSWORD_RECOVERY_EMAIL: "casella@example.test" }, {
        sendMail: async () => {
          throw new Error("non deve inviare");
        },
        writeReport: () => {
          throw new Error("non deve scrivere il report");
        },
      }),
    ).rejects.toThrow(/interruzione/);
    expect(db.committed).toBe(false);
    expect(db.userWrites).toBe(0);
  });
});

type Harness = ResetDb & { upserts: string[]; userWrites: number; committed: boolean };

function fakeDb(options: { setting: string; failOnUser?: number }): Harness {
  const db: Harness = {
    upserts: [] as string[],
    userWrites: 0,
    committed: false,
    appSetting: {
      async findUnique() {
        return options.setting ? { value: options.setting } : null;
      },
      async upsert(args: { create: Record<string, unknown> }) {
        db.upserts.push(String(args.create.value));
        return {};
      },
    },
    supplier: {
      async findFirst() {
        return { id: "supplier-1" };
      },
      async create() {
        return { id: "supplier-1", code: "FORN-01" };
      },
    },
    user: {
      async findFirst() {
        return null;
      },
      async create() {
        db.userWrites += 1;
        if (options.failOnUser && db.userWrites === options.failOnUser) {
          throw new Error("interruzione");
        }
        return {};
      },
      async update() {
        db.userWrites += 1;
        return {};
      },
    },
    session: {
      async updateMany() {
        return {};
      },
    },
    async $transaction<T>(fn: (tx: typeof db) => Promise<T>) {
      const before = db.userWrites;
      const upsertsBefore = db.upserts.length;
      try {
        const value = await fn(db);
        db.committed = true;
        return value;
      } catch (error) {
        db.userWrites = before;
        db.upserts.splice(upsertsBefore);
        db.committed = false;
        throw error;
      }
    },
  };
  return db;
}
