import { describe, expect, it } from "vitest";
import {
  hsDocsClusterStatus,
  isLogisticsOk,
  isSchedaOperativaComplete,
  listSchedaOperativaGaps,
  normalizeSiteAccess,
  schedaCompletionPercent,
  siteAccessClusterStatus,
  type SchedaOperativaInput,
} from "@/lib/domain/scheda-operativa";

function complete(overrides: Partial<SchedaOperativaInput> = {}): SchedaOperativaInput {
  return {
    siteAccess: "AZIENDA_TECNICI_ACCREDITATI",
    hsDocs: "DOC_APPROVATA",
    electrical: ["NESSUNA"],
    civil: ["NESSUNA"],
    otherWorks: "Nessuna",
    otherWorksNa: true,
    delivery: "GIA_CONSEGNATO",
    unloading: "CLIENTE",
    liftResponsibility: "NON_RICHIESTO",
    liftTypes: [],
    ...overrides,
  };
}

describe("scheda operativa", () => {
  it("è completa con tutti i cluster valorizzati correttamente", () => {
    expect(isSchedaOperativaComplete(complete())).toBe(true);
    expect(listSchedaOperativaGaps(complete())).toHaveLength(0);
    expect(isSchedaOperativaComplete(complete({ siteAccess: "N_A", hsDocs: "N_A" }))).toBe(
      true,
    );
  });

  it("Accesso in attesa conferma resta alert (non OK)", () => {
    expect(siteAccessClusterStatus("ACCESSO_IN_ATTESA")).toBe("alert");
    expect(siteAccessClusterStatus("PORTALE_HS_CONFORME")).toBe("ok");
    expect(siteAccessClusterStatus("")).toBe("missing");
    const gaps = listSchedaOperativaGaps(
      complete({ siteAccess: "ACCESSO_IN_ATTESA" }),
    );
    expect(gaps.map((g) => g.code)).toContain("ACCESS_WAIT");
    expect(isSchedaOperativaComplete(complete({ siteAccess: "ACCESSO_IN_ATTESA" }))).toBe(
      false,
    );
  });

  it("Documentazione sicurezza OK solo con approvata o N/A", () => {
    expect(hsDocsClusterStatus("DOC_APPROVATA")).toBe("ok");
    expect(hsDocsClusterStatus("N_A")).toBe("ok");
    expect(hsDocsClusterStatus("DOC_INVIATA")).toBe("alert");
    expect(
      listSchedaOperativaGaps(complete({ hsDocs: "DOC_DA_INVIARE" })).map((g) => g.code),
    ).toContain("HS_WAIT");
  });

  it("normalizza legacy senza mostrarli come OK a caso", () => {
    expect(normalizeSiteAccess("DA_VERIFICARE")).toBe("ACCESSO_IN_ATTESA");
    expect(normalizeSiteAccess("APPROVATO")).toBe("AZIENDA_TECNICI_ACCREDITATI");
    expect(siteAccessClusterStatus(normalizeSiteAccess("DA_VERIFICARE"))).toBe("alert");
  });

  it("segnala i cluster mancanti", () => {
    const gaps = listSchedaOperativaGaps(
      complete({ siteAccess: "", electrical: [], liftResponsibility: "AZIENDA", liftTypes: [] }),
    );
    expect(gaps.map((g) => g.code)).toEqual(
      expect.arrayContaining(["ACCESS", "ELEC", "LIFT_TYPE"]),
    );
  });

  it("richiede testo se Altro è selezionato", () => {
    const gaps = listSchedaOperativaGaps(
      complete({ electrical: ["ALTRO"], electricalOther: "" }),
    );
    expect(gaps.map((g) => g.code)).toContain("ELEC_ALTRO");
  });

  it("Logistica non è OK con solo «Materiale da consegnare»", () => {
    const onlyPending = complete({ delivery: "DA_CONSEGNARE", unloading: "CLIENTE" });
    expect(isSchedaOperativaComplete(onlyPending)).toBe(false);
    expect(listSchedaOperativaGaps(onlyPending).map((g) => g.code)).toContain(
      "DELIVERY_PENDING",
    );
    expect(isLogisticsOk("DA_CONSEGNARE", "CLIENTE")).toBe(false);
    expect(isLogisticsOk("GIA_CONSEGNATO", "CLIENTE")).toBe(true);
    expect(isLogisticsOk("GIORNO_POSA", "AZIENDA")).toBe(true);
    expect(isLogisticsOk("RITIRO_CLIENTE", "INSTALLATORE")).toBe(true);
    expect(isLogisticsOk("GIA_CONSEGNATO", "")).toBe(false);
  });

  it("percentuale 100% solo se completa; mai contraddizione con gap aperti", () => {
    expect(schedaCompletionPercent(complete())).toBe(100);
    const withWait = complete({ siteAccess: "ACCESSO_IN_ATTESA" });
    expect(isSchedaOperativaComplete(withWait)).toBe(false);
    expect(schedaCompletionPercent(withWait)).toBeLessThan(100);
  });

  it("mezzi Azienda richiedono conferma in cantiere; Cliente/Installatore/Non richiesto no", () => {
    const aziendaPending = complete({
      liftResponsibility: "AZIENDA",
      liftTypes: ["PLE"],
      liftOnSiteStatus: "DA_VERIFICARE",
    });
    expect(listSchedaOperativaGaps(aziendaPending).map((g) => g.code)).toContain(
      "LIFT_ON_SITE",
    );
    expect(isSchedaOperativaComplete(aziendaPending)).toBe(false);

    const aziendaOk = complete({
      liftResponsibility: "AZIENDA",
      liftTypes: ["PLE"],
      liftOnSiteStatus: "CONFERMATO",
    });
    expect(listSchedaOperativaGaps(aziendaOk).map((g) => g.code)).not.toContain(
      "LIFT_ON_SITE",
    );
    expect(isSchedaOperativaComplete(aziendaOk)).toBe(true);

    expect(
      listSchedaOperativaGaps(
        complete({
          liftResponsibility: "CLIENTE",
          liftTypes: ["PLE"],
          liftOnSiteStatus: "DA_VERIFICARE",
        }),
      ).map((g) => g.code),
    ).not.toContain("LIFT_ON_SITE");
    expect(
      listSchedaOperativaGaps(
        complete({ liftResponsibility: "NON_RICHIESTO" }),
      ).map((g) => g.code),
    ).not.toContain("LIFT_ON_SITE");
  });
});
