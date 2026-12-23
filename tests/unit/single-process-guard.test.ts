import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

describe("single Node process production guard", () => {
  it("start-production.ps1 refuses duplicate launch via PID file", () => {
    const script = readFileSync(
      path.join(process.cwd(), "scripts", "start-production.ps1"),
      "utf8",
    );
    expect(script).toMatch(/ONE Node process|singolo processo|Un solo processo/i);
    expect(script).toMatch(/app\.pid/);
    expect(script).toMatch(/Get-Process -Id \$oldPid/);
  });

  it("launcher CMD usa lo stesso guard PowerShell", () => {
    const cmd = readFileSync(
      path.join(process.cwd(), "START-PLANNING-TOOL.cmd"),
      "utf8",
    );
    expect(cmd).toMatch(/one-click-local\.ps1/);
    expect(cmd).toMatch(/start-production\.ps1/);
    const local = readFileSync(
      path.join(process.cwd(), "scripts", "one-click-local.ps1"),
      "utf8",
    );
    expect(local).toMatch(/start-production\.ps1/);
  });
});
