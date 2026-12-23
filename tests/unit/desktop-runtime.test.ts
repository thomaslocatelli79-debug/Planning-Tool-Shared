import { describe, expect, it } from "vitest";
import {
  buildHealthPayload,
  decideBackendLaunch,
  defaultDesktopConfig,
  extractPortFromUrl,
  healthUrl,
  isInternalPlannerUrl,
  isLoopbackHost,
  isPackagedRuntime,
  parseDesktopAppConfig,
  pendingMigrationNames,
  resolveDesktopPaths,
  shouldKillBackendOnExit,
  shouldOpenInSystemBrowser,
  splitSqliteStatements,
  toPrismaSqliteUrl,
} from "@/lib/domain/desktop-runtime";

describe("desktop runtime config", () => {
  it("default locale non e' 3000 in modo irreversibile", () => {
    const cfg = defaultDesktopConfig();
    expect(cfg.appMode).toBe("local");
    expect(cfg.port).toBe(18765);
    expect(cfg.serverUrl).toBe("http://127.0.0.1:18765");
    expect(cfg.bind).toBe("127.0.0.1");
  });

  it("accetta APP_SERVER_URL remoto futuro senza ricostruire l'app", () => {
    const cfg = parseDesktopAppConfig({
      APP_MODE: "remote",
      APP_SERVER_URL: "https://planning.azienda.example",
    });
    expect(cfg.appMode).toBe("remote");
    expect(cfg.serverUrl).toBe("https://planning.azienda.example");
    expect(extractPortFromUrl(cfg.serverUrl)).toBe(443);
  });

  it("parse json locale con porta custom", () => {
    const cfg = parseDesktopAppConfig({
      appMode: "local",
      serverUrl: "http://127.0.0.1:3000",
      port: 3000,
    });
    expect(cfg.port).toBe(3000);
    expect(healthUrl(cfg)).toBe("http://127.0.0.1:3000/api/health");
  });
});

describe("desktop data paths", () => {
  it("development usa cwd/data senza PLANNING_PACKAGED", () => {
    const paths = resolveDesktopPaths({ PLANNING_PACKAGED: undefined }, "C:\\repo");
    expect(isPackagedRuntime({})).toBe(false);
    expect(paths.databaseFile.replace(/\\/g, "/")).toMatch(/repo\/data\/planner\.db$/);
    expect(paths.backupDir.replace(/\\/g, "/")).toMatch(/repo\/backups$/);
  });

  it("packaged usa %LOCALAPPDATA%\\PlanningTool\\data\\planner.db", () => {
    const paths = resolveDesktopPaths(
      {
        PLANNING_PACKAGED: "1",
        LOCALAPPDATA: "C:\\Users\\Example\\AppData\\Local",
      },
      "C:\\Program Files\\Planning Tool",
    );
    expect(paths.databaseFile.replace(/\\/g, "/")).toBe(
      "C:/Users/Example/AppData/Local/PlanningTool/data/planner.db",
    );
    expect(paths.backupDir.replace(/\\/g, "/")).toBe(
      "C:/Users/Example/AppData/Local/PlanningTool/backups",
    );
    expect(paths.logDir.replace(/\\/g, "/")).toBe(
      "C:/Users/Example/AppData/Local/PlanningTool/logs",
    );
    expect(toPrismaSqliteUrl(paths.databaseFile)).toBe(
      "file:C:/Users/Example/AppData/Local/PlanningTool/data/planner.db",
    );
  });

  it("PLANNING_DATA_DIR override non usa Program Files", () => {
    const paths = resolveDesktopPaths({
      PLANNING_PACKAGED: "1",
      PLANNING_DATA_DIR: "D:\\PlanningTool-test",
    });
    expect(paths.root.replace(/\\/g, "/")).toBe("D:/PlanningTool-test");
    expect(paths.databaseFile.includes("Program Files")).toBe(false);
  });
});

describe("backend launch / health / navigation", () => {
  it("riusa backend gia' healthy e non lo uccide in chiusura", () => {
    expect(
      decideBackendLaunch({
        appMode: "local",
        healthOk: true,
        portBusy: true,
        portOwnerIsOurs: true,
      }),
    ).toEqual({ action: "reuse", reason: "healthy-existing" });
    expect(
      shouldKillBackendOnExit({ weSpawnedBackend: false, reusedExisting: true }),
    ).toBe(false);
  });

  it("non avvia un secondo backend se la porta e' di terzi", () => {
    const decision = decideBackendLaunch({
      appMode: "local",
      healthOk: false,
      portBusy: true,
      portOwnerIsOurs: false,
    });
    expect(decision.action).toBe("fail");
  });

  it("remote non avvia backend locale", () => {
    expect(
      decideBackendLaunch({
        appMode: "remote",
        healthOk: false,
        portBusy: false,
        portOwnerIsOurs: false,
      }).action,
    ).toBe("skip");
  });

  it("health payload minimo", () => {
    const payload = buildHealthPayload(new Date("2026-08-31T20:00:00.000Z"));
    expect(payload.ok).toBe(true);
    expect(payload.service).toBe("planning-tool");
  });

  it("HTTPS e host non loopback si aprono nel browser di sistema", () => {
    expect(shouldOpenInSystemBrowser("https://contoso.sharepoint.com/file")).toBe(
      true,
    );
    expect(shouldOpenInSystemBrowser("http://127.0.0.1:18765/planning")).toBe(
      false,
    );
    expect(isLoopbackHost("localhost")).toBe(true);
    const cfg = defaultDesktopConfig();
    expect(
      isInternalPlannerUrl("http://127.0.0.1:18765/login", cfg),
    ).toBe(true);
  });
});

describe("migration additive (no reset)", () => {
  it("applica solo migration mancanti in ordine", () => {
    const pending = pendingMigrationNames(
      [
        "20260831100000_final_refinement_team_sync_force_planning",
        "20260804200235_init",
      ],
      ["20260804200235_init"],
    );
    expect(pending).toEqual([
      "20260831100000_final_refinement_team_sync_force_planning",
    ]);
  });

  it("split SQL ignora commenti e non genera comandi reset", () => {
    const statements = splitSqliteStatements(`
-- Additive
ALTER TABLE "PlanningAssignment" ADD COLUMN "operationalConflict" BOOLEAN NOT NULL DEFAULT 0;
CREATE INDEX "idx" ON "PlanningAssignment"("operationalConflict");
`);
    expect(statements).toHaveLength(2);
    expect(statements.some((s) => /reset/i.test(s))).toBe(false);
    expect(statements[0]).toContain("ADD COLUMN");
  });
});
