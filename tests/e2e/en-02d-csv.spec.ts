import { expect, test } from "@playwright/test";
import { loginReady, logout } from "./helpers";

const KPI_HEADER =
  "Code;Status;Priority;Macro area;Planner;Crew;Planned start;Planned end;Planned days;Actual start;Actual end;Actual days;Outcome;Execution confirmation (historical);Execution confirmation date;Revisions;Postponements;Readiness %;Open blocks;Block responsibility";

const PROJECT_HEADER =
  "Code;Customer;Title;City;Province;Region;Macro area;Priority;Status;Planning;Readiness;Readiness %;Blocks;Execution confirmation (historical);Start;End;Days;Technicians;Crew;Supplier;Planner;Customer target date";

function csvText(body: Buffer): string {
  const text = body.toString("utf8");
  expect(text.charCodeAt(0)).toBe(0xfeff);
  return text.slice(1);
}

test("EN-02D CSV exports use English headers and the semicolon contract", async ({
  page,
}) => {
  const anonymous = await page.request.get("/api/export/kpi", { maxRedirects: 0 });
  expect(anonymous.status()).toBe(307);
  expect(anonymous.headers().location ?? "").toContain("/login");

  await loginReady(page, "hs");
  const denied = await page.request.get("/api/export/kpi");
  expect(denied.status()).toBe(403);
  expect(await denied.text()).toBe("Access denied.");
  await logout(page);

  await loginReady(page, "planner");

  const kpi = await page.request.get("/api/export/kpi");
  expect(kpi.status()).toBe(200);
  expect(kpi.headers()["content-type"]).toContain("text/csv");
  expect(kpi.headers()["content-disposition"]).toMatch(/^attachment; filename="kpi-.*\.csv"$/);
  const kpiText = csvText(await kpi.body());
  expect(kpiText.split("\r\n")[0]).toBe(KPI_HEADER);
  expect(KPI_HEADER.split(";")).toHaveLength(20);
  expect(kpiText).toContain("PERIOD SUMMARY");
  expect(kpiText).toContain("Projects planned");
  expect(kpiText).toContain("Start punctuality %");
  expect(kpiText).not.toContain("RIEPILOGO PERIODO");
  expect(kpiText).not.toContain(";Squadra;");

  const projects = await page.request.get("/api/export/commesse");
  expect(projects.status()).toBe(200);
  expect(projects.headers()["content-disposition"]).toContain('filename="commesse.csv"');
  const projectText = csvText(await projects.body());
  expect(projectText.split("\r\n")[0]).toBe(PROJECT_HEADER);
  expect(PROJECT_HEADER.split(";")).toHaveLength(22);
  expect(projectText).toContain("COM-2026-001");
  expect(projectText).not.toContain("Priorita'");
  expect(projectText).not.toContain(";Fornitore;");
});
