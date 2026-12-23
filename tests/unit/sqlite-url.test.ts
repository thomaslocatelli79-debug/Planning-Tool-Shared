import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  resolveProjectRoot,
  resolveSqliteDatabasePath,
  resolveSqliteDatabaseUrl,
} from "@/lib/sqlite-url";

describe("sqlite DATABASE_URL resolution", () => {
  it("keeps an absolute Windows URL unchanged apart from slash normalisation", () => {
    expect(
      resolveSqliteDatabaseUrl("file:C:/Users/Example/data/planner.db"),
    ).toBe("file:C:/Users/Example/data/planner.db");
  });

  it("resolves the documented relative URL against the project Prisma folder", () => {
    const cwd = "C:\\repo\\planning-tool";
    expect(resolveSqliteDatabaseUrl("file:../data/planner.db", cwd)).toBe(
      "file:C:/repo/planning-tool/data/planner.db",
    );
  });

  it("resolves the same relative URL from a Next standalone working directory", () => {
    const cwd = "C:\\repo\\planning-tool\\.next\\standalone";
    expect(resolveProjectRoot(cwd)).toBe("C:\\repo\\planning-tool");
    expect(resolveSqliteDatabaseUrl("file:../data/e2e.db", cwd)).toBe(
      "file:C:/repo/planning-tool/data/e2e.db",
    );
    expect(resolveSqliteDatabasePath("file:../data/planner.db", cwd)).toBe(
      path.resolve("C:/repo/planning-tool/data/planner.db"),
    );
  });
});
