import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isAllowedExternalHttpsUrl } from "@/lib/domain/external-https";
import {
  isPlanningFocusArrival,
  isPlanningFocusCellVisible,
  resolvePlanningFocus,
} from "@/lib/domain/planning-focus";
import {
  interpretPdfResponse,
  PDF_PREVIEW_MODE,
} from "@/lib/domain/pdf-preview";
import {
  applyCompletionAttachmentSentence,
  COMPLETION_ATTACHMENT_SENTENCE,
  CUSTOMER_MAIL_MILESTONE_LABELS,
  DEFAULT_CUSTOMER_MAIL_TEMPLATES,
  eligibleMilestones,
  generateCustomerMailDraft,
  MISSING_POST_SALES_EMAIL_WARNING,
  prepareCustomerMailSelection,
  resolveMasterTemplates,
  suggestMilestone,
  validatePostSalesEmailInput,
  type CustomerMailSnapshot,
} from "@/lib/domain/customer-mail";
import { can } from "@/lib/domain/permissions";

const root = path.resolve(process.cwd());

function snapshot(
  overrides: Partial<CustomerMailSnapshot> = {},
): CustomerMailSnapshot {
  return {
    projectId: "p1",
    projectCode: "AA-100",
    customerName: "Cliente Roma",
    siteName: "Roma",
    siteAddress: "Via Appia 1",
    contactEmail: "cliente@example.com",
    customerContactName: "Mario Rossi",
    plannerName: "Planner",
    companyLabel: "Azienda",
    projectTitle: "Porta automatica",
    projectStatus: "CONFERMATA",
    planningStatus: "CONFERMATA",
    postSalesEmail: "assistenza@example.com",
    schedaOperativaComplete: false,
    isPreplanning: false,
    plannedStart: "2026-11-03",
    liftingResponsibility: "",
    liftingTypes: [],
    liftingOtherText: "",
    unloadingCode: "",
    unloadingResponsibility: "",
    deliveryStatus: "",
    electricalPreparations: [],
    electricalOtherText: "",
    civilPreparations: [],
    civilOtherText: "",
    otherWorksNote: "",
    customerIssues: [],
    ...overrides,
  };
}

describe("LOCAL FIX 01-I — Google Maps ACL", () => {
  it("autorizza solo open_external_url e non la shell", () => {
    const capability = JSON.parse(
      readFileSync(path.join(root, "src-tauri/capabilities/default.json"), "utf8"),
    ) as { permissions: string[] };
    const permission = readFileSync(
      path.join(root, "src-tauri/permissions/open-external-url.toml"),
      "utf8",
    );
    expect(capability.permissions).toContain("allow-open-external-url");
    expect(capability.permissions.some((item) => item.startsWith("shell:"))).toBe(
      false,
    );
    expect(permission).toContain('commands.allow = ["open_external_url"]');
    expect(permission).not.toMatch(/shell/i);
  });

  it("mantiene il rifiuto degli URL non HTTPS", () => {
    expect(isAllowedExternalHttpsUrl("https://www.google.com/maps/search/?api=1&query=Roma")).toBe(
      true,
    );
    expect(isAllowedExternalHttpsUrl("http://maps.google.com/maps")).toBe(false);
    expect(isAllowedExternalHttpsUrl("https://127.0.0.1/maps")).toBe(false);
    expect(isAllowedExternalHttpsUrl("https://user:pass@example.com/")).toBe(false);
    expect(isAllowedExternalHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedExternalHttpsUrl("file:///C:/Windows/win.ini")).toBe(false);
  });
});

describe("LOCAL FIX 01-I — Planning focus senza pannello", () => {
  it("il deep-link di focus non è un'apertura del pannello", () => {
    expect(
      isPlanningFocusArrival({
        focusDate: "2026-10-30",
        focusTeam: "team-1",
      }),
    ).toBe(true);
    expect(isPlanningFocusArrival({ focusMissing: "1" })).toBe(true);
    expect(isPlanningFocusArrival({ progetto: "p1" } as never)).toBe(false);
  });

  it("multi-giorno e multi-squadra restano sulla prima cella visibile", () => {
    const focus = resolvePlanningFocus("p1", [
      {
        id: "late",
        status: "ATTIVA",
        startDate: "2026-11-02",
        endDate: "2026-11-04",
        teamId: "team-z",
        teamCode: "T02",
      },
      {
        id: "early",
        status: "ATTIVA",
        startDate: "2026-10-30",
        endDate: "2026-11-02",
        teamId: "team-a",
        teamCode: "T01",
      },
    ]);
    expect(focus.kind).toBe("cell");
    if (focus.kind !== "cell") return;
    expect(focus.date).toBe("2026-10-30");
    expect(focus.teamId).toBe("team-a");
    expect(
      isPlanningFocusCellVisible({
        projectId: "p1",
        date: focus.date,
        teamId: focus.teamId,
        blocks: [
          {
            projectId: "p1",
            teamId: "team-a",
            startDate: "2026-10-30",
            endDate: "2026-11-02",
          },
        ],
      }),
    ).toBe(true);
    expect(isPlanningFocusArrival(focus.kind === "cell" ? {
      focusDate: focus.date,
      focusTeam: focus.teamId,
    } : {})).toBe(true);
  });
});

describe("LOCAL FIX 01-I — anteprima PDF", () => {
  it("un PDF generato resta in anteprima nella stessa finestra", () => {
    const result = interpretPdfResponse({
      ok: true,
      status: 200,
      byteLength: 2200,
      contentDisposition: 'attachment; filename="Scheda-AA-100.pdf"',
    });
    expect(result).toEqual({
      ok: true,
      mode: PDF_PREVIEW_MODE,
      filename: "Scheda-AA-100.pdf",
    });
    expect(PDF_PREVIEW_MODE).toBe("in-app");
  });

  it("mostra l'errore del server e non un successo vuoto", () => {
    expect(
      interpretPdfResponse({
        ok: false,
        status: 403,
        byteLength: 0,
        contentDisposition: null,
        serverError: "Non autorizzato",
      }).ok,
    ).toBe(false);
    const empty = interpretPdfResponse({
      ok: true,
      status: 200,
      byteLength: 0,
      contentDisposition: null,
    });
    expect(empty.ok).toBe(false);
  });

  it("il componente non scarica il PDF in silenzio", () => {
    const source = readFileSync(
      path.join(root, "src/components/domain/scheda-print-actions.tsx"),
      "utf8",
    );
    expect(source).toContain('data-testid="pdf-preview"');
    expect(source).toContain('data-testid="pdf-preview-print"');
    expect(source).toContain('data-testid="pdf-preview-save"');
    expect(source).toContain('data-testid="scheda-crea-pdf"');
    expect(source).not.toContain("a.click()");
    expect(source).not.toContain('target="_blank"');
  });
});

describe("LOCAL FIX 01-I — mail di completamento", () => {
  it("una commessa completata propone COMPLETAMENTO LAVORI", () => {
    const completed = snapshot({
      projectStatus: "COMPLETATA",
      planningStatus: "COMPLETATA",
      isPreplanning: false,
    });
    expect(suggestMilestone(completed)).toBe("COMPLETION");
    expect(CUSTOMER_MAIL_MILESTONE_LABELS.COMPLETION).toBe("Work completed");
    const draft = generateCustomerMailDraft({
      milestone: "COMPLETION",
      snapshot: completed,
    });
    expect(draft.subject).toContain("Completamento lavori");
    expect(draft.subject).toContain("AA-100");
    expect(draft.subject).toContain("Cliente Roma");
    expect(draft.body).toContain("Porta automatica");
    expect(draft.body).toContain("Roma");
    expect(draft.body).toContain("assistenza@example.com");
    expect(draft.body).toContain("Azienda");
    expect(draft.body).not.toContain(COMPLETION_ATTACHMENT_SENTENCE);
    expect(draft.body).not.toMatch(/collaudo|certificat|consegna dei documenti/i);
  });

  it("la scheda operativa al 100% non implica il completamento", () => {
    const planned = snapshot({
      projectStatus: "CONFERMATA",
      schedaOperativaComplete: true,
      isPreplanning: false,
      plannedStart: "2026-11-03",
    });
    expect(suggestMilestone(planned)).toBe("INSTALLATION_PLANNED");
    expect(eligibleMilestones(planned)).not.toContain("COMPLETION");
  });

  it("una commessa pianificata propone l'installazione pianificata", () => {
    const planned = snapshot({
      projectStatus: "IN_CORSO",
      isPreplanning: false,
      plannedStart: "2026-11-03",
    });
    expect(suggestMilestone(planned)).toBe("INSTALLATION_PLANNED");
  });

  it("un modello in conflitto resta selezionabile e avvisa", () => {
    const completed = snapshot({ projectStatus: "COMPLETATA" });
    const selection = prepareCustomerMailSelection({
      snapshot: completed,
      requested: "PREPLANNING",
    });
    expect(selection.suggested).toBe("COMPLETION");
    expect(selection.selected).toBe("PREPLANNING");
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: completed,
    });
    expect(draft.warnings.join(" ")).toMatch(/does not match the project's current status/i);
  });

  it("senza email post vendita avvisa e non inventa un indirizzo", () => {
    const draft = generateCustomerMailDraft({
      milestone: "COMPLETION",
      snapshot: snapshot({
        projectStatus: "COMPLETATA",
        postSalesEmail: null,
      }),
    });
    expect(draft.warnings).toContain(MISSING_POST_SALES_EMAIL_WARNING);
    expect(draft.body).not.toMatch(/@/);
  });

  it("rifiuta un'email post vendita non valida e accetta il campo vuoto", () => {
    expect(validatePostSalesEmailInput("non-valida").ok).toBe(false);
    expect(validatePostSalesEmailInput("").ok).toBe(true);
    expect(validatePostSalesEmailInput("assistenza@example.com")).toEqual({
      ok: true,
      value: "assistenza@example.com",
    });
  });

  it("la frase sugli allegati è spenta di default e si aggiunge solo se scelta", () => {
    const base = snapshot({ projectStatus: "COMPLETATA" });
    const off = generateCustomerMailDraft({
      milestone: "COMPLETION",
      snapshot: base,
    });
    expect(off.body).not.toContain(COMPLETION_ATTACHMENT_SENTENCE);
    const on = generateCustomerMailDraft({
      milestone: "COMPLETION",
      snapshot: base,
      includeAttachmentSentence: true,
    });
    expect(on.body).toContain(COMPLETION_ATTACHMENT_SENTENCE);
    expect(applyCompletionAttachmentSentence(on.body, false)).not.toContain(
      COMPLETION_ATTACHMENT_SENTENCE,
    );
  });

  it("i template già personalizzati restano invariati", () => {
    const resolved = resolveMasterTemplates({
      PREPLANNING: {
        subject: "Oggetto personalizzato {{PROJECT_ID}}",
        intro: "Testo personalizzato",
        main: "Corpo personalizzato",
        closing: "Chiusura personalizzata",
      },
    });
    expect(resolved.registry.PREPLANNING.subject).toBe(
      "Oggetto personalizzato {{PROJECT_ID}}",
    );
    expect(resolved.registry.INSTALLATION_PLANNED.subject).toBe(
      DEFAULT_CUSTOMER_MAIL_TEMPLATES.INSTALLATION_PLANNED.subject,
    );
    expect(resolved.registry.COMPLETION.subject).toContain("Completamento lavori");
  });

  it("mantiene i permessi esistenti", () => {
    expect(can("PLANNER", "contatto_cliente.registra")).toBe(true);
    expect(can("ADMIN", "personalizzazione.gestisci")).toBe(true);
    expect(can("INSTALLATORE", "contatto_cliente.registra")).toBe(false);
    expect(can("INSTALLATORE", "personalizzazione.gestisci")).toBe(false);
    expect(can("VIEWER", "contatto_cliente.registra")).toBe(false);
  });
});
