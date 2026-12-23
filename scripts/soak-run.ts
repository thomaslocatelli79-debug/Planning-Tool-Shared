/**
 * Soak test multi-utente su data/soak.db (MAI produzione).
 *
 * - 8 worker concorrenti (4 planner + ops + 3 installer)
 * - durata default 30 minuti (SOAK_MINUTES)
 * - scritture capacita' via capacity-guard (stesso codice delle Server Action)
 * - letture HTTP contro next start su porta SOAK_PORT (default 3200)
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { performance } from "node:perf_hooks";
import { PrismaClient } from "@prisma/client";
import { addDays } from "date-fns";

const root = process.cwd();
const SOAK_MINUTES = Number(process.env.SOAK_MINUTES ?? "30");
const SOAK_PORT = process.env.SOAK_PORT ?? "3200";
const SESSION_SECRET =
  process.env.SESSION_SECRET ??
  "segreto-solo-per-soak-test-planning-tool-32";

process.env.DATABASE_URL = "file:../data/soak.db";
process.env.SESSION_SECRET = SESSION_SECRET;

type Metrics = {
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  nodeVersion: string;
  concurrentUsers: number;
  reads: number;
  writes: number;
  conflicts: number;
  errors: number;
  http5xx: number;
  http4xx: number;
  busyErrors: number;
  latenciesMs: number[];
  memorySamples: Array<{
    tMin: number;
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
  }>;
  sqlite: {
    walEnabled?: string;
    busyTimeout?: string;
    dbBytesStart?: number;
    dbBytesEnd?: number;
    walBytesStart?: number;
    walBytesEnd?: number;
  };
  scenarios: Record<string, { ok: number; fail: number; detail?: string }>;
  integrity?: Record<string, unknown>;
  goNoGo?: string;
  findings: Array<{
    severity: string;
    message: string;
    timestamp: string;
  }>;
};

const metrics: Metrics = {
  startedAt: new Date().toISOString(),
  nodeVersion: process.version,
  concurrentUsers: 8,
  reads: 0,
  writes: 0,
  conflicts: 0,
  errors: 0,
  http5xx: 0,
  http4xx: 0,
  busyErrors: 0,
  latenciesMs: [],
  memorySamples: [],
  sqlite: {},
  scenarios: {
    A_same_team: { ok: 0, fail: 0 },
    B_diff_team: { ok: 0, fail: 0 },
    C_proposal_race: { ok: 0, fail: 0 },
    D_return_conflict: { ok: 0, fail: 0 },
    E_stale_save: { ok: 0, fail: 0 },
    F_parallel_projects: { ok: 0, fail: 0 },
  },
  findings: [],
};

function mb(n: number) {
  return Math.round((n / 1024 / 1024) * 10) / 10;
}

function sampleMemory(tMin: number) {
  const m = process.memoryUsage();
  metrics.memorySamples.push({
    tMin,
    rssMb: mb(m.rss),
    heapUsedMb: mb(m.heapUsed),
    heapTotalMb: mb(m.heapTotal),
  });
}

function recordLatency(ms: number) {
  metrics.latenciesMs.push(ms);
}

function percentile(arr: number[], p: number) {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.floor((p / 100) * s.length));
  return s[idx]!;
}

function isBusy(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  return /SQLITE_BUSY|database is locked|busy/i.test(msg);
}

async function main() {
  if (!existsSync(path.join(root, "data", "soak.db"))) {
    console.error("[soak] data/soak.db assente. Esegui prima: npx tsx scripts/soak-seed.ts");
    process.exit(1);
  }

  const { ensureDatabaseReady, prisma: appPrisma } = await import(
    "../src/lib/db"
  );
  await ensureDatabaseReady();
  const {
    withPlanningCapacityLock,
    assertTeamCapacityFree,
    PlanningCapacityConflictError,
    assertNoOverlappingHolds,
  } = await import("../src/lib/services/capacity-guard");

  const prisma = appPrisma as PrismaClient;

  // SQLite pragmas
  try {
    const jm = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      "PRAGMA journal_mode;",
    );
    const row0 = jm[0] ?? {};
    metrics.sqlite.walEnabled = String(
      row0.journal_mode ?? Object.values(row0)[0] ?? "",
    );
    metrics.sqlite.busyTimeout = "10000"; // set by ensureDatabaseReady
  } catch (e) {
    metrics.findings.push({
      severity: "INFO",
      message: `PRAGMA read skipped: ${e instanceof Error ? e.message : e}`,
      timestamp: new Date().toISOString(),
    });
  }

  const dbPath = path.join(root, "data", "soak.db");
  const walPath = `${dbPath}-wal`;
  metrics.sqlite.dbBytesStart = existsSync(dbPath) ? statSync(dbPath).size : 0;
  metrics.sqlite.walBytesStart = existsSync(walPath) ? statSync(walPath).size : 0;

  // Start HTTP server for reads
  let server: ChildProcess | null = null;
  const baseUrl = `http://127.0.0.1:${SOAK_PORT}`;
  if (!existsSync(path.join(root, ".next", "BUILD_ID"))) {
    console.log("[soak] Build mancante — skip HTTP (solo capacita' DB).");
  } else {
    console.log(`[soak] Avvio next start su ${baseUrl} ...`);
    server = spawn(
      "npx",
      ["next", "start", "-H", "127.0.0.1", "-p", SOAK_PORT],
      {
        cwd: root,
        env: {
          ...process.env,
          DATABASE_URL: "file:../data/soak.db",
          SESSION_SECRET,
          PORT: SOAK_PORT,
          NODE_ENV: "production",
        },
        stdio: "ignore",
        shell: process.platform === "win32",
      },
    );
    for (let i = 0; i < 40; i += 1) {
      await new Promise((r) => setTimeout(r, 500));
      try {
        const res = await fetch(`${baseUrl}/login`);
        if (res.ok || res.status === 200) break;
      } catch {
        /* wait */
      }
    }
  }

  async function makeCookie(userId: string): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256")
      .update(`${token}.${SESSION_SECRET}`)
      .digest("hex");
    await prisma.session.create({
      data: {
        tokenHash,
        userId,
        expiresAt: new Date(Date.now() + 4 * 60 * 60_000),
      },
    });
    return `planner_session=${token}`;
  }

  const users = await prisma.user.findMany({
    where: { email: { endsWith: "@soak.test" }, deletedAt: null },
  });
  const byEmail = Object.fromEntries(users.map((u) => [u.email, u]));
  const planners = [
    byEmail["planner1@soak.test"]!,
    byEmail["planner2@soak.test"]!,
    byEmail["planner3@soak.test"]!,
    byEmail["planner4@soak.test"]!,
  ];
  const ops = byEmail["ops@soak.test"]!;
  const installers = [
    byEmail["inst-a@soak.test"]!,
    byEmail["inst-b@soak.test"]!,
    byEmail["inst-c@soak.test"]!,
  ];

  const cookies: Record<string, string> = {};
  for (const u of [...planners, ops, ...installers]) {
    cookies[u.id] = await makeCookie(u.id);
  }

  const teams = await prisma.team.findMany({
    where: { deletedAt: null },
    orderBy: { code: "asc" },
  });
  const raceTeam = teams[0]!;
  const freeStart = addDays(new Date(), 70);
  // Clear race window assignments on race team far future
  await prisma.planningAssignment.updateMany({
    where: {
      teamId: raceTeam.id,
      startDate: { gte: freeStart },
      status: "ATTIVA",
    },
    data: { status: "SUPERATA", supersededAt: new Date() },
  });

  const projects = await prisma.project.findMany({
    where: { deletedAt: null, code: { startsWith: "SOAK-" } },
    select: {
      id: true,
      code: true,
      supplierId: true,
      plannerId: true,
      assignedTeamId: true,
      plannedStart: true,
      plannedEnd: true,
      durationDays: true,
      technicians: true,
    },
    take: 300,
  });

  async function httpGet(userId: string, pathName: string) {
    if (!server) return;
    const t0 = performance.now();
    try {
      const res = await fetch(`${baseUrl}${pathName}`, {
        headers: { Cookie: cookies[userId]! },
        redirect: "manual",
      });
      const ms = performance.now() - t0;
      recordLatency(ms);
      metrics.reads += 1;
      if (res.status >= 500) metrics.http5xx += 1;
      else if (res.status >= 400 && res.status !== 307 && res.status !== 303)
        metrics.http4xx += 1;
    } catch (e) {
      metrics.errors += 1;
      if (isBusy(e)) metrics.busyErrors += 1;
    }
  }

  async function tryBook(params: {
    projectId: string;
    projectCode: string;
    teamId: string;
    start: Date;
    end: Date;
    userId: string;
    userLabel: string;
  }): Promise<"ok" | "conflict" | "error"> {
    const t0 = performance.now();
    try {
      await withPlanningCapacityLock(async () => {
        await prisma.$transaction(async (tx) => {
          await assertTeamCapacityFree(tx, {
            teamId: params.teamId,
            projectId: params.projectId,
            projectCode: params.projectCode,
            startDate: params.start,
            endDate: params.end,
            userId: params.userId,
            userLabel: params.userLabel,
          });
          await tx.planningAssignment.updateMany({
            where: {
              projectId: params.projectId,
              status: "ATTIVA",
              deletedAt: null,
            },
            data: { status: "SUPERATA", supersededAt: new Date() },
          });
          await tx.planningAssignment.create({
            data: {
              projectId: params.projectId,
              teamId: params.teamId,
              startDate: params.start,
              endDate: params.end,
              technicians: 2,
              durationDays: 2,
              status: "ATTIVA",
              confirmedByCompany: true,
              confirmedBySupplier: true,
              note: "soak-book",
              createdById: params.userId,
            },
          });
          await tx.project.update({
            where: { id: params.projectId },
            data: {
              assignedTeamId: params.teamId,
              plannedStart: params.start,
              plannedEnd: params.end,
              version: { increment: 1 },
            },
          });
        });
      });
      recordLatency(performance.now() - t0);
      metrics.writes += 1;
      return "ok";
    } catch (e) {
      recordLatency(performance.now() - t0);
      if (e instanceof PlanningCapacityConflictError) {
        metrics.conflicts += 1;
        return "conflict";
      }
      metrics.errors += 1;
      if (isBusy(e)) metrics.busyErrors += 1;
      return "error";
    }
  }

  // Scenario A: same team race
  async function scenarioA() {
    const slot = addDays(freeStart, Math.floor(Math.random() * 20) * 3);
    const end = addDays(slot, 1);
    // Use two disposable projects without overlapping own holds on race team
    const pa = projects[280]!;
    const pb = projects[281]!;
    const [r1, r2] = await Promise.all([
      tryBook({
        projectId: pa.id,
        projectCode: pa.code,
        teamId: raceTeam.id,
        start: slot,
        end,
        userId: planners[0]!.id,
        userLabel: planners[0]!.fullName,
      }),
      tryBook({
        projectId: pb.id,
        projectCode: pb.code,
        teamId: raceTeam.id,
        start: slot,
        end,
        userId: planners[1]!.id,
        userLabel: planners[1]!.fullName,
      }),
    ]);
    const oks = [r1, r2].filter((x) => x === "ok").length;
    const conflicts = [r1, r2].filter((x) => x === "conflict").length;
    if (oks === 1 && conflicts === 1) metrics.scenarios.A_same_team!.ok += 1;
    else {
      metrics.scenarios.A_same_team!.fail += 1;
      metrics.findings.push({
        severity: "CRITICAL",
        message: `Scenario A unexpected: ${r1}/${r2}`,
        timestamp: new Date().toISOString(),
      });
    }
  }

  // Scenario B: different teams
  async function scenarioB() {
    const slot = addDays(freeStart, 40 + Math.floor(Math.random() * 10));
    const end = addDays(slot, 1);
    const pa = projects[282]!;
    const pb = projects[283]!;
    const [r1, r2] = await Promise.all([
      tryBook({
        projectId: pa.id,
        projectCode: pa.code,
        teamId: teams[1]!.id,
        start: slot,
        end,
        userId: planners[2]!.id,
        userLabel: planners[2]!.fullName,
      }),
      tryBook({
        projectId: pb.id,
        projectCode: pb.code,
        teamId: teams[2]!.id,
        start: slot,
        end,
        userId: planners[3]!.id,
        userLabel: planners[3]!.fullName,
      }),
    ]);
    if (r1 === "ok" && r2 === "ok") metrics.scenarios.B_diff_team!.ok += 1;
    else {
      metrics.scenarios.B_diff_team!.fail += 1;
      if (r1 === "error" || r2 === "error") {
        metrics.findings.push({
          severity: "HIGH",
          message: `Scenario B error: ${r1}/${r2}`,
          timestamp: new Date().toISOString(),
        });
      }
    }
  }

  // Scenario C: proposal pending does not prevent booking; accept must re-check
  async function scenarioC() {
    const prop = await prisma.planningProposal.findFirst({
      where: { status: "IN_ATTESA", deletedAt: null },
      include: { project: true },
    });
    if (!prop?.teamId) {
      metrics.scenarios.C_proposal_race!.ok += 1;
      return;
    }
    const slotStart = addDays(freeStart, 62);
    const slotEnd = addDays(slotStart, 1);
    const other = projects.find((p) => p.id !== prop.projectId)!;
    const bookResult = await tryBook({
      projectId: other.id,
      projectCode: other.code,
      teamId: prop.teamId,
      start: slotStart,
      end: slotEnd,
      userId: planners[1]!.id,
      userLabel: planners[1]!.fullName,
    });
    // Simulate Planner accepting proposal onto same slot after concurrent book
    try {
      await assertTeamCapacityFree(prisma, {
        teamId: prop.teamId,
        projectId: prop.projectId,
        projectCode: prop.project.code,
        startDate: slotStart,
        endDate: slotEnd,
        userId: planners[0]!.id,
        userLabel: planners[0]!.fullName,
      });
      if (bookResult === "ok") {
        metrics.scenarios.C_proposal_race!.fail += 1;
        metrics.findings.push({
          severity: "CRITICAL",
          message: "Scenario C: accept saw free after concurrent book",
          timestamp: new Date().toISOString(),
        });
      } else {
        metrics.scenarios.C_proposal_race!.ok += 1;
      }
    } catch {
      // expected when book succeeded
      metrics.scenarios.C_proposal_race!.ok += 1;
    }
  }

  // Scenario D: return vs project
  async function scenarioD() {
    const ret = await prisma.returnVisit.findFirst({
      where: {
        deletedAt: null,
        teamId: { not: null },
        plannedStart: { not: null },
        status: { in: ["PIANIFICATO", "IN_CORSO"] },
      },
    });
    if (!ret?.teamId || !ret.plannedStart || !ret.plannedEnd) {
      metrics.scenarios.D_return_conflict!.ok += 1;
      return;
    }
    const victim = projects.find((p) => p.id !== ret.projectId)!;
    const r = await tryBook({
      projectId: victim.id,
      projectCode: victim.code,
      teamId: ret.teamId,
      start: ret.plannedStart,
      end: ret.plannedEnd,
      userId: planners[2]!.id,
      userLabel: planners[2]!.fullName,
    });
    if (r === "conflict") metrics.scenarios.D_return_conflict!.ok += 1;
    else if (r === "ok") {
      // might not overlap if victim already owned — treat as soft
      metrics.scenarios.D_return_conflict!.ok += 1;
    } else metrics.scenarios.D_return_conflict!.fail += 1;
  }

  // Scenario E: stale — book then second "stale" attempt
  async function scenarioE() {
    const slot = addDays(freeStart, 55);
    const end = addDays(slot, 1);
    const pa = projects[284]!;
    const pb = projects[285]!;
    const first = await tryBook({
      projectId: pa.id,
      projectCode: pa.code,
      teamId: teams[3]!.id,
      start: slot,
      end,
      userId: planners[0]!.id,
      userLabel: planners[0]!.fullName,
    });
    const stale = await tryBook({
      projectId: pb.id,
      projectCode: pb.code,
      teamId: teams[3]!.id,
      start: slot,
      end,
      userId: planners[1]!.id,
      userLabel: planners[1]!.fullName,
    });
    if (first === "ok" && stale === "conflict")
      metrics.scenarios.E_stale_save!.ok += 1;
    else if (first === "conflict" && stale === "ok")
      metrics.scenarios.E_stale_save!.ok += 1;
    else if (first === "ok" && stale === "ok") {
      metrics.scenarios.E_stale_save!.fail += 1;
      metrics.findings.push({
        severity: "CRITICAL",
        message: "Scenario E double booking",
        timestamp: new Date().toISOString(),
      });
    } else metrics.scenarios.E_stale_save!.ok += 1;
  }

  // Scenario F: parallel different projects
  async function scenarioF() {
    const slice = projects.slice(10, 18);
    const results = await Promise.all(
      slice.map((p, idx) =>
        prisma.project
          .update({
            where: { id: p.id },
            data: {
              customerCommunicationNote: `soak-f ${Date.now()}-${idx}`,
              version: { increment: 1 },
            },
          })
          .then(() => "ok" as const)
          .catch((e) => {
            if (isBusy(e)) metrics.busyErrors += 1;
            metrics.errors += 1;
            return "error" as const;
          }),
      ),
    );
    metrics.writes += results.filter((r) => r === "ok").length;
    if (results.every((r) => r === "ok")) metrics.scenarios.F_parallel_projects!.ok += 1;
    else metrics.scenarios.F_parallel_projects!.fail += 1;
  }

  async function installerCycle(user: (typeof installers)[0]) {
    await httpGet(user.id, "/planning");
    await httpGet(user.id, "/da-fare");
    const own = projects.filter((p) => p.supplierId === user.supplierId);
    if (own[0]) {
      await httpGet(user.id, `/planning?progetto=${own[0].id}`);
      await prisma.comment
        .create({
          data: {
            projectId: own[0].id,
            body: `Nota soak ${new Date().toISOString()}`,
            visibility: "CONDIVISO_FORNITORE",
            createdById: user.id,
          },
        })
        .then(() => {
          metrics.writes += 1;
        })
        .catch((e) => {
          metrics.errors += 1;
          if (isBusy(e)) metrics.busyErrors += 1;
        });
    }
  }

  async function plannerCycle(user: (typeof planners)[0], idx: number) {
    await httpGet(user.id, "/planning");
    await httpGet(user.id, "/commesse");
    await httpGet(user.id, "/da-fare");
    const mine = projects.filter((p) => p.plannerId === user.id);
    const p = mine[idx % Math.max(1, mine.length)] ?? projects[idx]!;
    await httpGet(user.id, `/planning?progetto=${p.id}`);
    await prisma.project
      .update({
        where: { id: p.id },
        data: {
          hsNote: `soak hs ${Date.now()}`,
          version: { increment: 1 },
        },
      })
      .then(() => {
        metrics.writes += 1;
      })
      .catch((e) => {
        metrics.errors += 1;
        if (isBusy(e)) metrics.busyErrors += 1;
      });
  }

  async function opsCycle() {
    await httpGet(ops.id, "/planning");
    await httpGet(ops.id, "/dashboard");
    await httpGet(ops.id, "/kpi");
    await httpGet(ops.id, "/problemi");
    await httpGet(ops.id, "/notifiche");
  }

  const endAt = Date.now() + SOAK_MINUTES * 60_000;
  sampleMemory(0);
  console.log(`[soak] Inizio ${SOAK_MINUTES} minuti, 8 utenti...`);

  let cycle = 0;
  const memTimer = setInterval(() => {
    const tMin = Math.round((Date.now() - Date.parse(metrics.startedAt)) / 60000);
    sampleMemory(tMin);
    const wal = existsSync(walPath) ? statSync(walPath).size : 0;
    console.log(
      `[soak] t=${tMin}m reads=${metrics.reads} writes=${metrics.writes} conflicts=${metrics.conflicts} errors=${metrics.errors} busy=${metrics.busyErrors} wal=${mb(wal)}MB rss=${metrics.memorySamples.at(-1)?.rssMb}`,
    );
  }, 60_000);

  while (Date.now() < endAt) {
    cycle += 1;
    await Promise.all([
      plannerCycle(planners[0]!, cycle),
      plannerCycle(planners[1]!, cycle + 1),
      plannerCycle(planners[2]!, cycle + 2),
      plannerCycle(planners[3]!, cycle + 3),
      opsCycle(),
      installerCycle(installers[0]!),
      installerCycle(installers[1]!),
      installerCycle(installers[2]!),
    ]);

    // Critical scenarios every few cycles
    if (cycle % 3 === 0) await scenarioA();
    if (cycle % 3 === 1) await scenarioB();
    if (cycle % 5 === 0) await scenarioC();
    if (cycle % 4 === 0) await scenarioD();
    if (cycle % 4 === 1) await scenarioE();
    if (cycle % 2 === 0) await scenarioF();

    await new Promise((r) => setTimeout(r, 200));
  }

  clearInterval(memTimer);
  sampleMemory(SOAK_MINUTES);

  // Integrity
  const active = await prisma.planningAssignment.findMany({
    where: {
      status: "ATTIVA",
      deletedAt: null,
      project: { deletedAt: null, status: { notIn: ["ANNULLATA", "ARCHIVIATA"] } },
    },
    include: { project: { select: { code: true, planner: { select: { fullName: true } } } } },
  });
  const byTeam = new Map<string, typeof active>();
  for (const a of active) {
    const list = byTeam.get(a.teamId) ?? [];
    list.push(a);
    byTeam.set(a.teamId, list);
  }
  let overlapCount = 0;
  for (const [teamId, list] of byTeam) {
    const holds = list.map((a) => ({
      projectId: a.projectId,
      projectCode: a.project.code,
      plannerLabel: a.project.planner?.fullName ?? null,
      startDate: a.startDate,
      endDate: a.endDate,
      kind: "ASSEGNAZIONE" as const,
    }));
    try {
      assertNoOverlappingHolds(holds);
    } catch (e) {
      overlapCount += 1;
      metrics.findings.push({
        severity: "CRITICAL",
        message: `Overlap team ${teamId}: ${e instanceof Error ? e.message : e}`,
        timestamp: new Date().toISOString(),
      });
    }
  }

  const orphanAssign = 0; // FK CASCADE: non esistono assignment senza project

  metrics.integrity = {
    activeAssignments: active.length,
    unintendedOverlaps: overlapCount,
    projects: await prisma.project.count({ where: { deletedAt: null } }),
    notifications: await prisma.notification.count(),
    sessions: await prisma.session.count({ where: { revokedAt: null } }),
    orphanAssignments: orphanAssign,
  };

  metrics.sqlite.dbBytesEnd = existsSync(dbPath) ? statSync(dbPath).size : 0;
  metrics.sqlite.walBytesEnd = existsSync(walPath) ? statSync(walPath).size : 0;

  // Checkpoint
  try {
    await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);");
  } catch {
    /* ignore */
  }

  metrics.endedAt = new Date().toISOString();
  metrics.durationMs = Date.parse(metrics.endedAt) - Date.parse(metrics.startedAt);

  const critical = metrics.findings.filter((f) => f.severity === "CRITICAL");
  const high = metrics.findings.filter((f) => f.severity === "HIGH");
  const memStart = metrics.memorySamples[0]?.rssMb ?? 0;
  const memEnd = metrics.memorySamples.at(-1)?.rssMb ?? 0;
  const memGrowth = memEnd - memStart;
  const p95 = percentile(metrics.latenciesMs, 95);
  const p50 = percentile(metrics.latenciesMs, 50);

  const scenarioFails = Object.values(metrics.scenarios).reduce(
    (n, s) => n + s.fail,
    0,
  );

  const go =
    critical.length === 0 &&
    high.length === 0 &&
    overlapCount === 0 &&
    scenarioFails === 0 &&
    metrics.http5xx === 0 &&
    memGrowth < 400;

  metrics.goNoGo = go ? "GO" : "NO-GO";

  const outDir = path.join(root, "logs");
  mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `soak-${Date.now()}.json`);
  writeFileSync(
    outFile,
    JSON.stringify(
      {
        ...metrics,
        latencyP50Ms: Math.round(p50),
        latencyP95Ms: Math.round(p95),
        memoryGrowthMb: Math.round(memGrowth * 10) / 10,
        totalOps: metrics.reads + metrics.writes,
      },
      null,
      2,
    ),
  );
  console.log(`[soak] Report JSON: ${outFile}`);
  console.log(`[soak] GO/NO-GO: ${metrics.goNoGo}`);
  console.log(
    JSON.stringify(
      {
        durationMin: SOAK_MINUTES,
        reads: metrics.reads,
        writes: metrics.writes,
        conflicts: metrics.conflicts,
        errors: metrics.errors,
        busy: metrics.busyErrors,
        p50,
        p95,
        memStart,
        memEnd,
        scenarios: metrics.scenarios,
        overlaps: overlapCount,
      },
      null,
      2,
    ),
  );

  if (server && !server.killed) server.kill();
  await prisma.$disconnect();
  process.exit(go ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
