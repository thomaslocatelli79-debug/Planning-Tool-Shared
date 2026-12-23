import { describe, expect, it } from "vitest";
import { buildMapsUrl } from "@/lib/domain/geo";
import {
  isAllowedExternalHttpsUrl,
  isGoogleMapsSearchUrl,
} from "@/lib/domain/external-https";
import {
  buildPlanningFocusHref,
  buildPlanningFocusRevealHref,
  isPlanningFocusCellVisible,
  planningFocusHasHidingFilters,
  resolvePlanningFocus,
} from "@/lib/domain/planning-focus";
import {
  describeSchedaPdfFailure,
  renderSchedaPdfBuffer,
} from "@/lib/services/scheda-pdf-render";
import { PRODUCT_NAME_DOCUMENT_HEADER } from "@/lib/domain/product-branding";
import { printViewHref } from "@/lib/domain/scheda-print";
import { shouldOpenInSystemBrowser } from "@/lib/domain/desktop-runtime";

describe("LOCAL FIX 01-H — Google Maps", () => {
  it("costruisce un URL Google Maps encoded dall'indirizzo cantiere", () => {
    const url = buildMapsUrl({
      siteAddress: "Via Roma 10",
      zipCode: "20100",
      city: "Milano",
      province: "MI",
    });
    expect(url).toContain("https://www.google.com/maps/search/");
    expect(url).toContain("api=1");
    expect(url).toContain("query=");
    expect(url).toContain(encodeURIComponent("Via Roma 10"));
    expect(url).toContain(encodeURIComponent("Milano"));
    expect(isGoogleMapsSearchUrl(url)).toBe(true);
    expect(shouldOpenInSystemBrowser(url)).toBe(true);
  });

  it("rifiuta javascript e loopback", () => {
    expect(isAllowedExternalHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedExternalHttpsUrl("http://127.0.0.1:18765/planning")).toBe(
      false,
    );
    expect(isAllowedExternalHttpsUrl("https://www.google.com/maps/search/?api=1&query=x")).toBe(
      true,
    );
    expect(isGoogleMapsSearchUrl("https://evil.example/maps")).toBe(false);
  });
});

describe("LOCAL FIX 01-H — Planning focus", () => {
  const projectId = "p1";

  it("commessa non pianificata → unscheduled", () => {
    const focus = resolvePlanningFocus(projectId, [
      {
        id: "a1",
        status: "ANNULLATA",
        startDate: "2026-10-30",
        endDate: "2026-10-31",
        teamId: "t1",
        teamCode: "SUB0011-T01",
      },
    ]);
    expect(focus.kind).toBe("unscheduled");
    expect(buildPlanningFocusHref(focus)).toContain("focusMissing=1");
    expect(buildPlanningFocusHref(focus)).not.toContain("focusDate=");
  });

  it("multi-giorno: prima cella = startDate della prima assignment ATTIVA", () => {
    const focus = resolvePlanningFocus(projectId, [
      {
        id: "a1",
        status: "ATTIVA",
        startDate: "2026-10-30T00:00:00",
        endDate: "2026-11-02T00:00:00",
        teamId: "team-1",
        teamCode: "SUB0011-T01",
      },
    ]);
    expect(focus.kind).toBe("cell");
    if (focus.kind !== "cell") return;
    expect(focus.date).toBe("2026-10-30");
    expect(focus.teamId).toBe("team-1");
    expect(focus.weekStart).toBe("2026-10-26");
    const href = buildPlanningFocusHref(focus);
    expect(href).toContain("data=2026-10-26");
    expect(href).toContain("focusDate=2026-10-30");
    expect(href).toContain("focusTeam=team-1");
    expect(href).not.toContain("squadra=team-1");
  });

  it("multi-squadra: ordine deterministico data, poi codice squadra, poi id", () => {
    const focus = resolvePlanningFocus(projectId, [
      {
        id: "b",
        status: "ATTIVA",
        startDate: "2026-10-30",
        endDate: "2026-10-30",
        teamId: "team-z",
        teamCode: "SUB0011-T02",
      },
      {
        id: "a",
        status: "ATTIVA",
        startDate: "2026-10-30",
        endDate: "2026-10-30",
        teamId: "team-a",
        teamCode: "SUB0011-T01",
      },
    ]);
    expect(focus.kind).toBe("cell");
    if (focus.kind !== "cell") return;
    expect(focus.teamId).toBe("team-a");
    expect(focus.teamCode).toBe("SUB0011-T01");
  });

  it("non usa la data di sintesi se manca un assignment ATTIVA", () => {
    const focus = resolvePlanningFocus(projectId, []);
    expect(focus).toEqual({ kind: "unscheduled", projectId });
  });

  it("filtri che nascondono la cella e reveal senza scrivere preferenze", () => {
    expect(
      planningFocusHasHidingFilters({ vista: "ritorni", squadra: "other" }),
    ).toBe(true);
    expect(planningFocusHasHidingFilters({ data: "2026-10-26" })).toBe(false);
    const cell = resolvePlanningFocus(projectId, [
      {
        id: "a1",
        status: "ATTIVA",
        startDate: "2026-10-30",
        endDate: "2026-10-30",
        teamId: "team-1",
        teamCode: "SUB0011-T01",
      },
    ]);
    expect(cell.kind).toBe("cell");
    if (cell.kind !== "cell") return;
    const reveal = buildPlanningFocusRevealHref(cell);
    expect(reveal).toContain("focusReveal=1");
    expect(
      isPlanningFocusCellVisible({
        projectId,
        date: "2026-10-30",
        teamId: "team-1",
        blocks: [
          {
            projectId,
            teamId: "team-1",
            startDate: "2026-10-30",
            endDate: "2026-11-01",
          },
        ],
      }),
    ).toBe(true);
    expect(
      isPlanningFocusCellVisible({
        projectId,
        date: "2026-10-30",
        teamId: "team-1",
        blocks: [
          {
            projectId,
            teamId: "team-other",
            startDate: "2026-10-30",
            endDate: "2026-10-30",
          },
        ],
      }),
    ).toBe(false);
  });
});

describe("LOCAL FIX 01-H — PDF / print path", () => {
  it("genera un PDF in memoria con branding Planning Tool", async () => {
    const buffer = await renderSchedaPdfBuffer({
      titleLines: ["Codice: ID10032", "Cliente: Rossi Srl"],
      sections: [{ title: "PIANIFICAZIONE", lines: ["Squadra: SUB0011-T01"] }],
      footer: "test",
      compress: false,
    });
    expect(buffer.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    const raw = buffer.toString("latin1");
    expect(raw).toMatch(/PLANNING TOOL/i);
    expect(PRODUCT_NAME_DOCUMENT_HEADER).toBe("PLANNING TOOL");
  });

  it("non maschera i fallimenti font/pdfkit con un successo", () => {
    expect(describeSchedaPdfFailure(new Error("ENOENT Helvetica.afm"))).toMatch(
      /PDF engine in this package is incomplete/i,
    );
    expect(describeSchedaPdfFailure(new Error("boom"))).toMatch(/could not be created/i);
  });

  it("STAMPA punta alla vista stampabile", () => {
    expect(printViewHref("abc")).toBe("/commesse/abc/stampa");
    expect(printViewHref("abc", true)).toBe("/commesse/abc/stampa?auto=1");
  });
});
