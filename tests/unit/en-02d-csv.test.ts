import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/utils/csv";

function headerList(relativePath: string): string[] {
  const source = readFileSync(resolve(process.cwd(), relativePath), "utf8");
  const match = source.match(/const headers = \[([\s\S]*?)\];/);
  if (!match) throw new Error(`Header array missing in ${relativePath}`);
  const block = match[1];
  if (block === undefined) throw new Error(`Header array missing in ${relativePath}`);
  return [...block.matchAll(/"([^"]+)"/g)].flatMap((found) =>
    found[1] === undefined ? [] : [found[1]],
  );
}

const KPI_HEADERS = [
  "Code",
  "Status",
  "Priority",
  "Macro area",
  "Planner",
  "Crew",
  "Planned start",
  "Planned end",
  "Planned days",
  "Actual start",
  "Actual end",
  "Actual days",
  "Outcome",
  "Execution confirmation (historical)",
  "Execution confirmation date",
  "Revisions",
  "Postponements",
  "Readiness %",
  "Open blocks",
  "Block responsibility",
];

const PROJECT_HEADERS = [
  "Code",
  "Customer",
  "Title",
  "City",
  "Province",
  "Region",
  "Macro area",
  "Priority",
  "Status",
  "Planning",
  "Readiness",
  "Readiness %",
  "Blocks",
  "Execution confirmation (historical)",
  "Start",
  "End",
  "Days",
  "Technicians",
  "Crew",
  "Supplier",
  "Planner",
  "Customer target date",
];

describe("EN-02D CSV export labels", () => {
  it("keeps the KPI column order in English", () => {
    expect(headerList("src/app/api/export/kpi/route.ts")).toEqual(KPI_HEADERS);
  });

  it("keeps the project-list column order in English", () => {
    expect(headerList("src/app/api/export/commesse/route.ts")).toEqual(PROJECT_HEADERS);
  });

  it("keeps the Excel-compatible semicolon CSV contract", () => {
    const csv = toCsv(
      ["Code", "Note"],
      [["A;B", 'quote "here"'], ["line\nbreak", null]],
    );
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Code;Note\r\n");
    expect(csv).toContain('"A;B";"quote ""here"""\r\n');
    expect(csv).toContain('"line\nbreak";\r\n');
  });
});
