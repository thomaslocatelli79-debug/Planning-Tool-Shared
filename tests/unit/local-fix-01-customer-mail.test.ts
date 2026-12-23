import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ADDITIONAL_CUSTOMER_HEADING,
  copiedIsNotSent,
  companyActivitiesHeading,
  CUSTOMER_MAIL_EVENTS,
  DEFAULT_CUSTOMER_MAIL_TEMPLATES,
  eligibleMilestones,
  extractCustomerResponsibilities,
  formatCopyAll,
  formatCopyBody,
  generateCustomerMailDraft,
  generatedIsNotSent,
  generateSyntheticMasterPreview,
  isMilestoneEligible,
  mapSchedaResponsibilities,
  mapStoredResponsibilityToBucket,
  NO_ELIGIBLE_CUSTOMER_MAIL_MESSAGE,
  PLANNER_WARNING_HEADING,
  PREDISPOSIZIONI_HEADING,
  PREDISPOSIZIONI_INTRO_INSTALLATION,
  PREDISPOSIZIONI_INTRO_PREPLANNING,
  prepareCustomerMailSelection,
  resolveMasterTemplates,
  statusLabel,
  statusOnCopy,
  statusOnGenerate,
  statusOnMarkSent,
  suggestMilestone,
  SYNTHETIC_PREVIEW_LABEL,
  validateTemplatePlaceholders,
  type CustomerMailSnapshot,
  type MasterTemplate,
  type MasterTemplateRegistry,
} from "@/lib/domain/customer-mail";
import { can } from "@/lib/domain/permissions";
import { denyInstallerOperationalWrite, type CurrentUser } from "@/lib/auth/guard";
import { PermissionError } from "@/lib/errors";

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
    isPreplanning: true,
    plannedStart: "2026-10-12",
    liftingResponsibility: "",
    liftingTypes: [],
    liftingOtherText: "",
    unloadingCode: "",
    unloadingResponsibility: "",
    deliveryStatus: "",
    customerContactName: "",
    plannerName: "",
    companyLabel: "Azienda",
    projectTitle: "Impianto",
    projectStatus: "BOZZA",
    planningStatus: "NON_PIANIFICATA",
    postSalesEmail: null,
    schedaOperativaComplete: false,
    electricalPreparations: [],
    electricalOtherText: "",
    civilPreparations: [],
    civilOtherText: "",
    otherWorksNote: "",
    customerIssues: [],
    ...overrides,
  };
}

describe("LOCAL FIX 01 — Customer Communication Engine", () => {
  it("PREPLANNING usa la data reale e non la inventa", () => {
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot(),
    });
    expect(draft.subject).toContain("AA-100");
    expect(draft.subject).toContain("Cliente Roma");
    expect(draft.subject).toMatch(/Programmazione installazione/i);
    expect(draft.body).toContain("12/10/2026");
    expect(draft.body).toMatch(/previsione di pianificazione/i);
    expect(draft.body).toMatch(/successivamente confermata/i);
    expect(draft.missing).not.toContain("PREPLANNED_DATE");
    expect(draft.body).not.toMatch(/\{\{/);
    expect(draft.subject.trim().length).toBeGreaterThan(0);
    expect(draft.body.trim().length).toBeGreaterThan(0);
  });

  it("PREPLANNING senza data: warning, nessuna data inventata, testo grammaticale", () => {
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot({ plannedStart: null }),
    });
    expect(draft.missing).toContain("PREPLANNED_DATE");
    expect(draft.warnings.some((w) => /not available|invented/i.test(w))).toBe(
      true,
    );
    expect(draft.body).not.toMatch(/\d{2}\/\d{2}\/\d{4}/);
    expect(draft.body).not.toMatch(/\{\{/);
    expect(draft.body).not.toMatch(/a partire dal\s*\./i);
    expect(draft.body).toMatch(/non risulta ancora disponibile/i);
    expect(draft.subject.trim().length).toBeGreaterThan(0);
    expect(draft.body.trim().length).toBeGreaterThan(0);
  });

  it("INSTALLATION_PLANNED usa la data ufficiale e non la previsione preplanning", () => {
    const planned = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({ isPreplanning: false, plannedStart: "2026-11-03" }),
    });
    expect(planned.body).toContain("03/11/2026");
    expect(planned.missing).not.toContain("INSTALLATION_DATE");

    const stillPre = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({ isPreplanning: true, plannedStart: "2026-11-03" }),
    });
    expect(stillPre.missing).toContain("INSTALLATION_DATE");
    expect(stillPre.warnings.some((w) => /not yet confirmed/i.test(w))).toBe(
      true,
    );
    expect(stillPre.body).not.toContain("03/11/2026");
  });

  it("mappa OUR_WORKS / CUSTOMER_WORKS solo da responsabilità strutturate", () => {
    const mapped = mapSchedaResponsibilities(
      snapshot({
        liftingResponsibility: "AZIENDA",
        liftingTypes: ["PLE"],
        unloadingCode: "CLIENTE",
        deliveryStatus: "RITIRO_CLIENTE",
      }),
    );
    expect(mapped.ourWorks.some((item) => /sollevamento/i.test(item))).toBe(true);
    expect(mapped.customerWorks).toEqual(
      expect.arrayContaining([
        "Scarico merce",
        "Ritiro materiale da parte del cliente",
      ]),
    );

    const installerLift = mapSchedaResponsibilities(
      snapshot({
        liftingResponsibility: "INSTALLATORE",
        unloadingCode: "DA_DEFINIRE",
        deliveryStatus: "DA_CONSEGNARE",
      }),
    );
    expect(installerLift.ourWorks.some((item) => /sollevamento/i.test(item))).toBe(
      true,
    );
    expect(installerLift.customerWorks).toEqual([]);
  });

  it("INSTALLATION_PLANNED include i gruppi nostro/cliente quando presenti", () => {
    const draft = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({
        isPreplanning: false,
        plannedStart: "2026-11-03",
        liftingResponsibility: "AZIENDA",
        unloadingCode: "CLIENTE",
      }),
    });
    expect(draft.body).toContain(companyActivitiesHeading("Azienda"));
    expect(draft.body).toContain(ADDITIONAL_CUSTOMER_HEADING);
    expect(draft.body).toMatch(/Scarico merce/);
    expect(draft.body).not.toMatch(/A nostro carico/i);
  });

  it("CUSTOMER_PROBLEM si attiva solo con responsibility CLIENTE", () => {
    const withCustomer = snapshot({
      isPreplanning: false,
      plannedStart: "2026-11-03",
      customerIssues: [
        {
          id: "i1",
          category: "CLIENTE_NON_PRONTO",
          categoryLabel: "Cliente non pronto",
          description: "Area non libera",
          requiredAction: "Liberare l'area di posa",
          occurredAt: "2026-09-20",
          impactsPlanning: true,
          proposedNewDate: "2026-11-20",
        },
      ],
    });
    expect(eligibleMilestones(withCustomer)).toContain("CUSTOMER_PROBLEM");
    const draft = generateCustomerMailDraft({
      milestone: "CUSTOMER_PROBLEM",
      snapshot: withCustomer,
    });
    expect(draft.body).toContain("Area non libera");
    expect(draft.body).toContain("Cliente non pronto");
    expect(draft.body).toContain("Liberare l'area di posa");
    expect(draft.body).not.toMatch(/colpa|inadempien/i);

    const companyIssue = snapshot({
      customerIssues: [],
    });
    expect(eligibleMilestones(companyIssue)).not.toContain("CUSTOMER_PROBLEM");
  });

  it("non-customer root cause non attiva CUSTOMER_PROBLEM", () => {
    const eligible = eligibleMilestones(
      snapshot({
        isPreplanning: true,
        customerIssues: [],
      }),
    );
    expect(eligible).toEqual(["PREPLANNING"]);
  });

  it("auto-selection e priorità problema cliente", () => {
    const pre = snapshot({ isPreplanning: true, plannedStart: "2026-10-12" });
    expect(suggestMilestone(pre)).toBe("PREPLANNING");
    expect(eligibleMilestones(pre)).toEqual(["PREPLANNING"]);

    const planned = snapshot({
      isPreplanning: false,
      plannedStart: "2026-11-03",
    });
    expect(suggestMilestone(planned)).toBe("INSTALLATION_PLANNED");

    const both = snapshot({
      isPreplanning: false,
      plannedStart: "2026-11-03",
      customerIssues: [
        {
          id: "i1",
          category: "ACCESSO_NEGATO",
          categoryLabel: "Accesso negato",
          description: "Badge non attivi",
          requiredAction: null,
          occurredAt: "2026-09-21",
          impactsPlanning: false,
          proposedNewDate: null,
        },
      ],
    });
    expect(eligibleMilestones(both)).toEqual([
      "INSTALLATION_PLANNED",
      "CUSTOMER_PROBLEM",
    ]);
    expect(suggestMilestone(both)).toBe("CUSTOMER_PROBLEM");
    expect(suggestMilestone(both, true)).toBe("CUSTOMER_PROBLEM");
  });

  it("scelta deliberata di un modello non coerente resta possibile", () => {
    const pre = snapshot({ isPreplanning: true, plannedStart: "2026-10-12" });
    expect(isMilestoneEligible(pre, "INSTALLATION_PLANNED")).toBe(false);
    expect(isMilestoneEligible(pre, "CUSTOMER_PROBLEM")).toBe(false);
    const forced = prepareCustomerMailSelection({
      snapshot: pre,
      requested: "INSTALLATION_PLANNED",
    });
    expect(forced.eligible).toEqual(["PREPLANNING"]);
    expect(forced.selected).toBe("INSTALLATION_PLANNED");
    expect(forced.suggested).toBe("PREPLANNING");
  });

  it("storico non rende eleggibile una milestone", () => {
    const planned = snapshot({
      isPreplanning: false,
      plannedStart: "2026-11-03",
    });
    const forced = prepareCustomerMailSelection({
      snapshot: planned,
      requested: "PREPLANNING",
    });
    expect(forced.eligible).toEqual(["INSTALLATION_PLANNED"]);
    expect(forced.selected).toBe("PREPLANNING");
    expect(forced.suggested).toBe("INSTALLATION_PLANNED");
    expect(forced.eligible).not.toContain("PREPLANNING");
    expect(isMilestoneEligible(planned, "PREPLANNING")).toBe(false);
  });

  it("installation planned non disponibile in semplice preplanning", () => {
    const pre = snapshot({
      isPreplanning: true,
      plannedStart: "2026-10-12",
      customerIssues: [],
    });
    expect(eligibleMilestones(pre)).toEqual(["PREPLANNING"]);
    expect(isMilestoneEligible(pre, "INSTALLATION_PLANNED")).toBe(false);
    expect(suggestMilestone(pre)).toBe("PREPLANNING");
  });

  it("nessuna milestone => nessuna bozza impropria", () => {
    const empty = snapshot({
      isPreplanning: false,
      plannedStart: null,
      customerIssues: [],
    });
    const selection = prepareCustomerMailSelection({
      snapshot: empty,
    });
    expect(selection.eligible).toEqual([]);
    expect(selection.suggested).toBeNull();
    expect(selection.selected).toBeNull();
    expect(NO_ELIGIBLE_CUSTOMER_MAIL_MESSAGE).toBe(
      "No customer communication to prepare at this stage",
    );
  });

  it("email destinatario mancante: warning, bozza comunque generabile", () => {
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot({ contactEmail: null }),
    });
    expect(draft.recipientAvailable).toBe(false);
    expect(draft.warnings).toContain("Recipient email is not available");
    expect(draft.body.length).toBeGreaterThan(20);
  });

  it("nessun placeholder irrisolto nel testo finale", () => {
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot({ plannedStart: null, siteAddress: "" }),
    });
    expect(draft.subject).not.toMatch(/\{\{/);
    expect(draft.body).not.toMatch(/\{\{/);
  });

  it("genera oggetto e corpo distinti", () => {
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot(),
    });
    expect(draft.subject.length).toBeGreaterThan(5);
    expect(draft.body.length).toBeGreaterThan(draft.subject.length);
  });

  it("la modifica della bozza non muta il Master", () => {
    const before = structuredClone(DEFAULT_CUSTOMER_MAIL_TEMPLATES);
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot(),
    });
    draft.subject = "MODIFICATO DAL PLANNER";
    draft.body = "Testo locale";
    expect(DEFAULT_CUSTOMER_MAIL_TEMPLATES).toEqual(before);
  });

  it("COPIA TUTTO separa oggetto e corpo", () => {
    const text = formatCopyAll("Oggetto prova", "Corpo prova");
    expect(text.startsWith("Oggetto: Oggetto prova")).toBe(true);
    expect(text).toContain("\n\nCorpo prova");
  });

  it("GENERATA e COPIATA non sono INVIATA", () => {
    expect(generatedIsNotSent()).toBe(true);
    expect(copiedIsNotSent()).toBe(true);
    expect(CUSTOMER_MAIL_EVENTS.GENERATED).not.toBe(CUSTOMER_MAIL_EVENTS.SENT);
    expect(CUSTOMER_MAIL_EVENTS.COPIED).not.toBe(CUSTOMER_MAIL_EVENTS.SENT);
  });

  it("valida i placeholder del master", () => {
    expect(
      validateTemplatePlaceholders("{{PROJECT_ID}}", "Ciao {{CUSTOMER_NAME}}"),
    ).toEqual({ ok: true });
    const invalid = validateTemplatePlaceholders(
      "{{FOO}}",
      "Testo {{HACK}}",
    );
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.unknown).toEqual(["FOO", "HACK"]);
  });

  it("Planner non modifica il Master: manca personalizzazione.gestisci", () => {
    expect(can("PLANNER", "personalizzazione.gestisci")).toBe(false);
    expect(can("PLANNER", "impostazioni.gestisci")).toBe(false);
    expect(can("PLANNER", "contatto_cliente.registra")).toBe(true);
    expect(can("ADMIN", "personalizzazione.gestisci")).toBe(true);
    expect(can("ADMIN", "impostazioni.gestisci")).toBe(true);
  });

  it("Installer non amministra template e non registra contatto cliente", () => {
    expect(can("INSTALLATORE", "impostazioni.gestisci")).toBe(false);
    expect(can("INSTALLATORE", "personalizzazione.gestisci")).toBe(false);
    expect(can("INSTALLATORE", "contatto_cliente.registra")).toBe(false);
    expect(can("INSTALLATORE_ADMIN", "contatto_cliente.registra")).toBe(false);
    const installer: CurrentUser = {
      id: "u1",
      email: "inst@local.test",
      username: "inst",
      fullName: "Installer",
      role: "INSTALLATORE",
      supplierId: "sup-a",
      supplierName: "Alfa",
      mustChangePassword: false,
      sessionId: "s1",
    };
    expect(() => denyInstallerOperationalWrite(installer)).toThrow(
      PermissionError,
    );
  });

  it("nessuna dipendenza Outlook/M365/AI nei default", () => {
    const blob = JSON.stringify(DEFAULT_CUSTOMER_MAIL_TEMPLATES).toLowerCase();
    expect(blob).not.toMatch(/mailto:|graph\.microsoft|smtp|oauth|openai|llm/);
  });
});

describe("LOCAL FIX 01 — Work Card CTA singole", () => {
  const source = readFileSync("src/components/domain/work-card.tsx", "utf8");

  it("una sola CTA visiva CAMBIA PLANNING per MAIN_ASSIGNMENT", () => {
    const mains = source.match(/targetType="MAIN_ASSIGNMENT"/g) ?? [];
    expect(mains).toHaveLength(1);
  });

  it("una sola action CONFERMA INSTALLAZIONE nella scheda", () => {
    const confirms = source.match(/action=\{plannerConfirmPlanningAction\}/g) ?? [];
    expect(confirms).toHaveLength(1);
    expect(source).toContain("planner-confirm-top");
    expect(source).not.toContain('data-testid="planner-confirm"');
    expect(source).not.toContain("Conferma pianificazione");
  });

  it("stessa action e stesse condizioni di visibilità CAMBIA", () => {
    expect(source).toContain("canCambiaPlanning && data.plannedStart && data.teamId");
    expect(source).toContain("CambiaPlanningTrigger");
    expect(source).toContain("plannerConfirmPlanningAction");
  });

  it("status chips invariati", () => {
    expect(source).toContain('label: "Preplanning"');
    expect(source).toContain('label: "Readiness"');
    expect(source).toContain('label: "Customer"');
    expect(source).toContain('label: "Installer"');
    expect(source).toContain('label: "Confirmation"');
    expect(source).toContain('aria-label="Progress"');
  });

  it("full view non usa bottoni full-width", () => {
    expect(source).toContain("work-card-expand");
    expect(source).not.toMatch(/className="w-full"\s*>\s*\n\s*CONFERMA INSTALLAZIONE/);
  });

  it("MAIN CAMBIA usa la variante compact, Ritorno/Snag no", () => {
    const compactMain = source.match(/<CambiaPlanningTrigger\s+compact/g) ?? [];
    expect(compactMain).toHaveLength(1);
    const allTriggers = source.match(/<CambiaPlanningTrigger/g) ?? [];
    expect(allTriggers).toHaveLength(2);
  });
});

describe("LOCAL FIX 01 — selezione milestone UI", () => {
  const draftUi = readFileSync(
    "src/components/domain/customer-mail-draft.tsx",
    "utf8",
  );

  it("mostra tutti i modelli e segnala quelli non coerenti", () => {
    expect(draftUi).not.toContain("storico / non corrente");
    expect(draftUi).toContain("CUSTOMER_MAIL_MILESTONES.map");
    expect(draftUi).toContain("non coerente con lo stato");
    expect(draftUi).toContain("customer-mail-empty");
    expect(draftUi).toContain("NO_ELIGIBLE_CUSTOMER_MAIL_MESSAGE");
  });

  it("PREDISPONI MAIL toolbar non e' ghost sul navy", () => {
    const openButton = draftUi.slice(
      draftUi.indexOf('data-testid="customer-mail-open"'),
      draftUi.indexOf("PREDISPONI MAIL CLIENTE"),
    );
    expect(openButton).toContain("min-h-8");
    expect(openButton).toContain("text-xs font-semibold");
    expect(openButton).toContain("text-slate-900");
    expect(openButton).toContain("bg-white");
    expect(openButton).not.toContain("bg-white/10");
    expect(openButton).not.toContain("text-[11px]");
  });

  it("apertura imposta GENERATA e non COPIATA; copia solo dopo click", () => {
    expect(draftUi).toContain("statusOnGenerate()");
    expect(draftUi).toContain("statusOnCopy");
    expect(draftUi).toContain("statusOnMarkSent");
    expect(draftUi).toContain("actionsArmed");
    expect(draftUi).toContain("mailSubject");
    expect(draftUi).toContain("mailBody");
    expect(draftUi).not.toContain("setEventNote(CUSTOMER_MAIL_EVENTS.COPIED)");
    expect(draftUi).toContain("PLANNER_WARNING_HEADING");
    expect(draftUi).toContain("Solo Planner");
  });

  it("01-D: subject/body forzano testo scuro (il trigger vive nel header text-white)", () => {
    const modal = draftUi.slice(
      draftUi.indexOf('data-testid="customer-mail-modal"'),
    );
    const panelOpen = modal.indexOf("max-w-2xl");
    const panel = modal.slice(panelOpen, panelOpen + 280);
    expect(panel).toContain("bg-white");
    expect(panel).toContain("text-slate-900");

    const subject = modal.slice(
      modal.indexOf('data-testid="customer-mail-subject"') - 280,
      modal.indexOf('data-testid="customer-mail-subject"'),
    );
    expect(subject).toContain("bg-white");
    expect(subject).toContain("text-slate-900");

    const body = modal.slice(
      modal.indexOf('data-testid="customer-mail-body"') - 280,
      modal.indexOf('data-testid="customer-mail-body"'),
    );
    expect(body).toContain("bg-white");
    expect(body).toContain("text-slate-900");
  });
});

describe("LOCAL FIX 01-D — Work Card header inheritance", () => {
  const workCard = readFileSync("src/components/domain/work-card.tsx", "utf8");

  it("PREDISPONI MAIL toolbar e' discendente del header text-white", () => {
    const header = workCard.slice(
      workCard.indexOf('data-testid="work-card"'),
      workCard.indexOf('data-testid="work-card-top-actions"'),
    );
    expect(header).toContain("text-white");
    expect(workCard).toContain("<CustomerMailControls");
  });
});

describe("LOCAL FIX 01 — CambiaPlanning compact variant", () => {
  const panel = readFileSync(
    "src/components/domain/cambia-planning-panel.tsx",
    "utf8",
  );

  it("la variante compact e' opt-in e non sostituisce il trigger globale", () => {
    expect(panel).toContain("compact = false");
    expect(panel).toContain('data-compact={compact ? "1" : "0"}');
    expect(panel).toContain("min-h-11 rounded-lg border-2");
    expect(panel).toContain("inline-flex min-h-8 shrink-0");
  });
});

function emptyTemplate(milestone: MasterTemplate["milestone"]): MasterTemplate {
  return {
    milestone,
    subject: "",
    intro: "",
    main: "",
    closing: "",
    body: "",
  };
}

function emptyRegistry(): MasterTemplateRegistry {
  return {
    PREPLANNING: emptyTemplate("PREPLANNING"),
    INSTALLATION_PLANNED: emptyTemplate("INSTALLATION_PLANNED"),
    CUSTOMER_PROBLEM: emptyTemplate("CUSTOMER_PROBLEM"),
    COMPLETION: emptyTemplate("COMPLETION"),
  };
}

describe("LOCAL FIX 01-C — fallback Master Template e stato bozza", () => {
  it("A/B/C: senza AppSetting (registry assente) PREPLANNING non è vuoto", () => {
    const resolved = resolveMasterTemplates({});
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot({ contactEmail: null }),
      templates: resolved.registry,
    });
    expect(draft.subject.trim().length).toBeGreaterThan(0);
    expect(draft.body.trim().length).toBeGreaterThan(0);
    expect(draft.subject).toContain("AA-100");
    expect(draft.body).not.toMatch(/\{\{/);
    expect(resolved.warnings).toEqual([]);
  });

  it("D: custom AppSetting override il default", () => {
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot(),
      templates: {
        ...DEFAULT_CUSTOMER_MAIL_TEMPLATES,
        PREPLANNING: {
          milestone: "PREPLANNING",
          subject: "Custom {{PROJECT_ID}}",
          intro: "",
          main: "Corpo custom per {{CUSTOMER_NAME}} il {{PREPLANNED_DATE}}",
          closing: "",
          body: "Corpo custom per {{CUSTOMER_NAME}} il {{PREPLANNED_DATE}}",
        },
      },
    });
    expect(draft.subject).toBe("Custom AA-100");
    expect(draft.body).toContain("Corpo custom per Cliente Roma");
    expect(draft.body).toContain("12/10/2026");
  });

  it("E: custom vuoto/invalido non produce bozza vuota", () => {
    const resolved = resolveMasterTemplates({
      PREPLANNING: { subject: "   ", body: "{{NOT_A_PLACEHOLDER}}" },
    });
    expect(resolved.warnings.some((w) => /not valid|empty/i.test(w))).toBe(true);
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot(),
      templates: emptyRegistry(),
    });
    expect(draft.subject.trim().length).toBeGreaterThan(0);
    expect(draft.body.trim().length).toBeGreaterThan(0);
    expect(draft.subject).toMatch(/Programmazione installazione/);
    expect(draft.warnings.some((w) => /default Master Template/i.test(w))).toBe(
      true,
    );
  });

  it("F: placeholder reali sostituiti", () => {
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot({
        projectCode: "ID10000",
        customerName: "Rossi Srl",
        plannedStart: "2026-11-23",
      }),
    });
    expect(draft.subject).toContain("ID10000");
    expect(draft.subject).toContain("Rossi Srl");
    expect(draft.body).toContain("ID10000");
    expect(draft.body).toContain("23/11/2026");
    expect(draft.body).not.toContain("{{PROJECT_ID}}");
    expect(draft.body).not.toContain("{{CUSTOMER_NAME}}");
  });

  it("G: dato mancante non lascia token visibili", () => {
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot({ plannedStart: null, siteAddress: "" }),
    });
    expect(draft.body).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
    expect(draft.subject).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
  });

  it("H: email destinatario assente: warning, subject/body comunque generati", () => {
    const draft = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot({ contactEmail: null }),
    });
    expect(draft.recipientAvailable).toBe(false);
    expect(draft.warnings).toContain("Recipient email is not available");
    expect(draft.subject.trim().length).toBeGreaterThan(0);
    expect(draft.body.trim().length).toBeGreaterThan(0);
  });

  it("I/J: apertura = GENERATA, non COPIATA", () => {
    expect(statusOnGenerate()).toBe("GENERATA");
    expect(statusLabel(statusOnGenerate())).toBe("Status: Generated — not sent");
    expect(statusOnGenerate()).not.toBe("COPIATA");
  });

  it("K/L/M: copy esplicita → COPIATA; N: sent solo dopo mark", () => {
    expect(statusOnCopy("GENERATA")).toBe("COPIATA");
    expect(statusOnCopy("COPIATA")).toBe("COPIATA");
    expect(statusOnMarkSent()).toBe("INVIATA");
    expect(statusOnCopy("INVIATA")).toBe("INVIATA");
    expect(statusLabel("INVIATA")).toBe("Status: Sent (manual)");
  });

  it("O: INSTALLATION_PLANNED non regredisce", () => {
    const draft = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({ isPreplanning: false, plannedStart: "2026-11-03" }),
    });
    expect(draft.body).toContain("03/11/2026");
    expect(draft.subject.trim().length).toBeGreaterThan(0);
    const empty = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({ isPreplanning: false, plannedStart: "2026-11-03" }),
      templates: emptyRegistry(),
    });
    expect(empty.body).toContain("03/11/2026");
  });

  it("P: CUSTOMER_PROBLEM non regredisce", () => {
    const withCustomer = snapshot({
      isPreplanning: false,
      plannedStart: "2026-11-03",
      customerIssues: [
        {
          id: "i1",
          category: "CLIENTE_NON_PRONTO",
          categoryLabel: "Cliente non pronto",
          description: "Area non libera",
          requiredAction: "Liberare l'area di posa",
          occurredAt: "2026-09-20",
          impactsPlanning: true,
          proposedNewDate: "2026-11-20",
        },
      ],
    });
    const draft = generateCustomerMailDraft({
      milestone: "CUSTOMER_PROBLEM",
      snapshot: withCustomer,
    });
    expect(draft.body).toContain("Area non libera");
    expect(eligibleMilestones(withCustomer)).toContain("CUSTOMER_PROBLEM");
    const empty = generateCustomerMailDraft({
      milestone: "CUSTOMER_PROBLEM",
      snapshot: withCustomer,
      templates: emptyRegistry(),
    });
    expect(empty.body).toContain("Area non libera");
  });
});

describe("LOCAL FIX 01-C — audit action privacy", () => {
  const actionSrc = readFileSync("src/app/actions/customer-mail.ts", "utf8");

  it("GENERATE/COPY/MARK_SENT non serializzano body o secret", () => {
    expect(actionSrc).toContain("CUSTOMER_MAIL_AUDIT_ACTIONS.GENERATE");
    expect(actionSrc).toContain("CUSTOMER_MAIL_AUDIT_ACTIONS.COPY");
    expect(actionSrc).toContain("CUSTOMER_MAIL_AUDIT_ACTIONS.MARK_SENT");
    expect(actionSrc).toContain("mailSubject: draft.subject");
    expect(actionSrc).toContain("mailBody: draft.body");
    expect(actionSrc).not.toMatch(/details:\s*\{[\s\S]*body:/);
    expect(actionSrc).not.toMatch(/details:[\s\S]{0,200}password/);
    expect(actionSrc).toContain("CUSTOMER_MAIL_AUDIT_ACTIONS.TEMPLATE_SAVE");
    expect(actionSrc).toContain("requireActionUser(\"personalizzazione.gestisci\")");
  });
});

describe("LOCAL FIX 01-F — responsibility extractor and smart mail", () => {
  it("1-2: electrical and civil structured preparations are CUSTOMER", () => {
    const extracted = extractCustomerResponsibilities(
      snapshot({
        electricalPreparations: ["LINEA_ALIMENTAZIONE_QUADRO"],
        civilPreparations: ["FOSSA_RAMPA"],
      }),
    );
    expect(extracted.customerPreparations.map((row) => row.sourceCode)).toEqual(
      expect.arrayContaining(["LINEA_ALIMENTAZIONE_QUADRO", "FOSSA_RAMPA"]),
    );
    expect(
      extracted.customerPreparations.every((row) => row.bucket === "CUSTOMER"),
    ).toBe(true);
    expect(
      extracted.customerPreparations.every(
        (row) => row.completionStatus === "REQUIRED_UNKNOWN",
      ),
    ).toBe(true);
  });

  it("3-4: NESSUNA and NON_APPLICABILE are omitted", () => {
    const extracted = extractCustomerResponsibilities(
      snapshot({
        electricalPreparations: ["NESSUNA"],
        civilPreparations: ["NON_APPLICABILE"],
      }),
    );
    expect(extracted.customerPreparations).toEqual([]);
    expect(extracted.unresolvedResponsibilities).toEqual([]);
  });

  it("5: DA_VERIFICARE is unresolved, never customer", () => {
    const extracted = extractCustomerResponsibilities(
      snapshot({ electricalPreparations: ["DA_VERIFICARE"] }),
    );
    expect(extracted.customerPreparations).toEqual([]);
    expect(extracted.unresolvedResponsibilities[0]?.bucket).toBe("UNRESOLVED");
    expect(extracted.warnings.some((w) => /To be checked/i.test(w))).toBe(true);
    const draft = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({
        isPreplanning: false,
        plannedStart: "2026-11-03",
        electricalPreparations: ["DA_VERIFICARE"],
      }),
    });
    expect(draft.body).not.toContain(PREDISPOSIZIONI_HEADING);
    expect(draft.body).not.toMatch(/^- Da verificare/m);
  });

  it("6-7: ALTRO with text is customer verbatim; without text is warning only", () => {
    const withText = extractCustomerResponsibilities(
      snapshot({
        electricalPreparations: ["ALTRO"],
        electricalOtherText: "Quadro dedicato piano interrato",
      }),
    );
    expect(withText.customerPreparations[0]?.label).toBe(
      "Quadro dedicato piano interrato",
    );
    expect(withText.customerPreparations[0]?.bucket).toBe("CUSTOMER");

    const without = extractCustomerResponsibilities(
      snapshot({ electricalPreparations: ["ALTRO"], electricalOtherText: "  " }),
    );
    expect(without.customerPreparations).toEqual([]);
    expect(without.warnings.some((w) => /Other/i.test(w))).toBe(true);
    const draft = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({
        isPreplanning: false,
        plannedStart: "2026-11-03",
        electricalPreparations: ["ALTRO"],
      }),
    });
    expect(draft.body).not.toMatch(/^- Altro$/m);
    expect(draft.warnings.some((w) => /Other/i.test(w))).toBe(true);
  });

  it("8: otherWorksNote is never silently CUSTOMER", () => {
    const extracted = extractCustomerResponsibilities(
      snapshot({ otherWorksNote: "Pitturazione facciata" }),
    );
    expect(extracted.customerPreparations).toEqual([]);
    expect(
      extracted.additionalCustomerResponsibilities.some((row) =>
        /Pitturazione/i.test(row.label),
      ),
    ).toBe(false);
    expect(extracted.unresolvedResponsibilities[0]?.category).toBe("OTHER_WORKS");
    const draft = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({
        isPreplanning: false,
        plannedStart: "2026-11-03",
        otherWorksNote: "Pitturazione facciata",
      }),
    });
    expect(draft.body).not.toContain("Pitturazione facciata");
  });

  it("9-10: legacy electrical and civil codes resolve to human labels", () => {
    const extracted = extractCustomerResponsibilities(
      snapshot({
        electricalPreparations: ["LINEA_ALIMENTAZIONE", "PLC_BMS"],
        civilPreparations: ["FORI_CAROTAGGI", "CONTROTELAIO"],
      }),
    );
    const labels = extracted.customerPreparations.map((row) => row.label);
    expect(labels.some((label) => /alimentazione/i.test(label))).toBe(true);
    expect(labels.some((label) => /PLC|BMS|interfaccia/i.test(label))).toBe(true);
    expect(labels.some((label) => /fori|cavi|carotaggi/i.test(label))).toBe(true);
    expect(labels.some((label) => /controtelaio/i.test(label))).toBe(true);
    expect(labels.join(" ")).not.toContain("LINEA_ALIMENTAZIONE");
    expect(labels.join(" ")).not.toContain("FORI_CAROTAGGI");
  });

  it("11-16: lifting, unloading and customer pickup mappings", () => {
    expect(mapStoredResponsibilityToBucket("AZIENDA")).toBe("COMPANY");
    expect(mapStoredResponsibilityToBucket("CLIENTE")).toBe("CUSTOMER");
    expect(mapStoredResponsibilityToBucket("INSTALLATORE")).toBe("COMPANY");
    expect(mapStoredResponsibilityToBucket("A_CURA_AZIENDA")).toBe("COMPANY");
    expect(mapStoredResponsibilityToBucket("A_CURA_CLIENTE")).toBe("CUSTOMER");
    expect(mapStoredResponsibilityToBucket("DA_DEFINIRE")).toBe("UNRESOLVED");
    expect(mapStoredResponsibilityToBucket("NON_RICHIESTO")).toBe("OMIT");

    const companyLift = extractCustomerResponsibilities(
      snapshot({ liftingResponsibility: "AZIENDA", liftingTypes: ["PLE"] }),
    );
    expect(companyLift.companyResponsibilities[0]?.bucket).toBe("COMPANY");
    expect(companyLift.companyResponsibilities[0]?.storedResponsibility).toBe(
      "AZIENDA",
    );

    const customerLift = extractCustomerResponsibilities(
      snapshot({ liftingResponsibility: "CLIENTE" }),
    );
    expect(customerLift.additionalCustomerResponsibilities[0]?.bucket).toBe(
      "CUSTOMER",
    );
    expect(customerLift.customerPreparations).toEqual([]);

    const installerLift = extractCustomerResponsibilities(
      snapshot({ liftingResponsibility: "INSTALLATORE" }),
    );
    expect(installerLift.companyResponsibilities[0]?.bucket).toBe("COMPANY");
    expect(installerLift.companyResponsibilities[0]?.storedResponsibility).toBe(
      "INSTALLATORE",
    );

    const unloadCompany = extractCustomerResponsibilities(
      snapshot({ unloadingCode: "AZIENDA" }),
    );
    expect(unloadCompany.companyResponsibilities[0]?.category).toBe("UNLOADING");
    const unloadCustomer = extractCustomerResponsibilities(
      snapshot({ unloadingCode: "CLIENTE" }),
    );
    expect(unloadCustomer.additionalCustomerResponsibilities[0]?.category).toBe(
      "UNLOADING",
    );
    const pickup = extractCustomerResponsibilities(
      snapshot({ deliveryStatus: "RITIRO_CLIENTE" }),
    );
    expect(pickup.additionalCustomerResponsibilities[0]?.sourceCode).toBe(
      "RITIRO_CLIENTE",
    );
  });

  it("17: UNKNOWN never silently CUSTOMER", () => {
    const extracted = extractCustomerResponsibilities(
      snapshot({
        liftingResponsibility: "TERZO",
        unloadingCode: "DA_DEFINIRE",
        deliveryStatus: "DA_CONSEGNARE",
      }),
    );
    expect(extracted.customerPreparations).toEqual([]);
    expect(extracted.additionalCustomerResponsibilities).toEqual([]);
    expect(extracted.unresolvedResponsibilities.length).toBeGreaterThan(0);
  });

  it("18-20: duplicates eliminated, no raw codes, empty headings omitted", () => {
    const extracted = extractCustomerResponsibilities(
      snapshot({
        electricalPreparations: [
          "LINEA_ALIMENTAZIONE_QUADRO",
          "LINEA_ALIMENTAZIONE_QUADRO",
        ],
      }),
    );
    expect(extracted.customerPreparations).toHaveLength(1);
    const emptyDraft = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({
        isPreplanning: false,
        plannedStart: "2026-11-03",
      }),
    });
    expect(emptyDraft.body).not.toContain(PREDISPOSIZIONI_HEADING);
    expect(emptyDraft.body).not.toContain(ADDITIONAL_CUSTOMER_HEADING);
    expect(emptyDraft.body).not.toContain(companyActivitiesHeading("Azienda"));
    expect(emptyDraft.body).not.toMatch(/LINEA_ALIMENTAZIONE_QUADRO|FOSSA_RAMPA/);
    expect(emptyDraft.body).not.toMatch(/\bundefined\b|\bnull\b/);
  });

  it("21-24: no false completion claims; PREPLANNING is not a confirmation", () => {
    const planned = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({
        isPreplanning: false,
        plannedStart: "2026-11-03",
        electricalPreparations: ["LINEA_ALIMENTAZIONE_QUADRO"],
        civilPreparations: ["FOSSA_RAMPA"],
        liftingResponsibility: "AZIENDA",
        unloadingCode: "CLIENTE",
      }),
    });
    expect(planned.body).toContain(PREDISPOSIZIONI_HEADING);
    expect(planned.body).toContain(PREDISPOSIZIONI_INTRO_INSTALLATION);
    expect(planned.body).toContain(ADDITIONAL_CUSTOMER_HEADING);
    expect(planned.body).toContain(companyActivitiesHeading("Azienda"));
    expect(planned.body).not.toMatch(/non avete ancora|non completat|ancora da realizzare|dovete ancora fare/i);
    expect(planned.body).not.toMatch(/predisposizione completata|già eseguit/i);

    const pre = generateCustomerMailDraft({
      milestone: "PREPLANNING",
      snapshot: snapshot({
        electricalPreparations: ["LINEA_INTERBLOCCO"],
      }),
    });
    expect(pre.body).toContain(PREDISPOSIZIONI_INTRO_PREPLANNING);
    expect(pre.body).toMatch(/futura installazione|data indicativa|periodo previsto/i);
    expect(pre.body).not.toMatch(/installazione confermata/i);
    expect(pre.body).not.toContain(PREDISPOSIZIONI_INTRO_INSTALLATION);
  });

  it("25: CUSTOMER_PROBLEM eligibility unchanged", () => {
    const withCustomer = snapshot({
      isPreplanning: false,
      plannedStart: "2026-11-03",
      customerIssues: [
        {
          id: "i1",
          category: "CLIENTE_NON_PRONTO",
          categoryLabel: "Cliente non pronto",
          description: "Area non libera",
          requiredAction: null,
          occurredAt: "2026-09-20",
          impactsPlanning: false,
          proposedNewDate: null,
        },
      ],
    });
    expect(eligibleMilestones(withCustomer)).toContain("CUSTOMER_PROBLEM");
    expect(
      eligibleMilestones(snapshot({ isPreplanning: false, plannedStart: "2026-11-03" })),
    ).not.toContain("CUSTOMER_PROBLEM");
  });

  it("26-29: default, custom, legacy BODY and restore default", () => {
    const defaults = DEFAULT_CUSTOMER_MAIL_TEMPLATES.INSTALLATION_PLANNED;
    expect(defaults.intro.length).toBeGreaterThan(0);
    expect(defaults.main.length).toBeGreaterThan(0);
    expect(defaults.closing.length).toBeGreaterThan(0);

    const custom = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({ isPreplanning: false, plannedStart: "2026-11-03" }),
      templates: {
        ...DEFAULT_CUSTOMER_MAIL_TEMPLATES,
        INSTALLATION_PLANNED: {
          ...defaults,
          intro: "INTRO-CUSTOM {{PROJECT_ID}}",
        },
      },
    });
    expect(custom.body).toContain("INTRO-CUSTOM AA-100");

    const legacy = resolveMasterTemplates({
      INSTALLATION_PLANNED: {
        subject: "Legacy {{PROJECT_ID}}",
        body: "Corpo legacy per {{CUSTOMER_NAME}} il {{INSTALLATION_DATE}}",
      },
    });
    expect(legacy.registry.INSTALLATION_PLANNED.main).toContain("Corpo legacy");
    const legacyDraft = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({ isPreplanning: false, plannedStart: "2026-11-03" }),
      templates: legacy.registry,
    });
    expect(legacyDraft.body).toContain("Corpo legacy per Cliente Roma");

    const restored = resolveMasterTemplates({});
    expect(restored.registry.INSTALLATION_PLANNED.intro).toBe(defaults.intro);
  });

  it("30-32: placeholder validation, unknown tokens and synthetic preview", () => {
    expect(
      validateTemplatePlaceholders("{{PROJECT_ID}}", "{{COMPANY_LABEL}} {{PLANNER_NAME}}"),
    ).toEqual({ ok: true });
    const invalid = validateTemplatePlaceholders("{{HACK}}", "ok");
    expect(invalid.ok).toBe(false);

    const preview = generateSyntheticMasterPreview({
      milestone: "INSTALLATION_PLANNED",
      template: DEFAULT_CUSTOMER_MAIL_TEMPLATES.INSTALLATION_PLANNED,
    });
    expect(preview.label).toBe(SYNTHETIC_PREVIEW_LABEL);
    expect(preview.draft.body).toContain("ES-ANTEPRIMA-001");
    expect(preview.draft.body).toContain(PREDISPOSIZIONI_HEADING);
    expect(preview.generatedSections).toContain(PREDISPOSIZIONI_HEADING);
    expect(preview.draft.body).not.toMatch(/\{\{/);
  });

  it("33-35: planner warnings stay outside mailBody and copy helpers", () => {
    const draft = generateCustomerMailDraft({
      milestone: "INSTALLATION_PLANNED",
      snapshot: snapshot({
        isPreplanning: false,
        plannedStart: "2026-11-03",
        electricalPreparations: ["DA_VERIFICARE", "ALTRO"],
        otherWorksNote: "Pitturazione facciata",
      }),
    });
    expect(draft.warnings.length).toBeGreaterThan(0);
    expect(draft.body).not.toContain(PLANNER_WARNING_HEADING);
    expect(draft.body).not.toContain("Pitturazione facciata");
    expect(formatCopyBody(draft.body)).not.toContain(PLANNER_WARNING_HEADING);
    expect(formatCopyAll(draft.subject, draft.body)).not.toContain(
      PLANNER_WARNING_HEADING,
    );
  });

  it("36-39: status semantics and permissions", () => {
    expect(statusOnGenerate()).toBe("GENERATA");
    expect(statusOnCopy("GENERATA")).toBe("COPIATA");
    expect(statusOnMarkSent()).toBe("INVIATA");
    expect(can("INSTALLATORE", "contatto_cliente.registra")).toBe(false);
    expect(can("INSTALLATORE", "personalizzazione.gestisci")).toBe(false);
    expect(can("VIEWER", "contatto_cliente.registra")).toBe(false);
    expect(can("VIEWER", "personalizzazione.gestisci")).toBe(false);
    expect(can("ADMIN", "personalizzazione.gestisci")).toBe(true);
  });
});

describe("LOCAL FIX 01-F — Master Mail UI location", () => {
  it("PERSONALIZZA contiene SCHEDA MASTER MAIL; Impostazioni non ha l'editor duplicato", () => {
    const personalizza = readFileSync(
      "src/app/(app)/personalizzazione/page.tsx",
      "utf8",
    );
    const impostazioni = readFileSync(
      "src/app/(app)/impostazioni/page.tsx",
      "utf8",
    );
    const adminUi = readFileSync(
      "src/components/domain/customer-mail-templates-admin.tsx",
      "utf8",
    );
    expect(personalizza).toContain("CustomerMailTemplatesAdmin");
    expect(adminUi).toContain("scheda-master-mail");
    expect(adminUi).toContain("SYNTHETIC_PREVIEW_LABEL");
    expect(adminUi).toContain("MASTER_EDITABLE_LABEL");
    expect(adminUi).toContain("GENERATED_CONTENT_LABEL");
    expect(impostazioni).not.toContain("<CustomerMailTemplatesAdmin");
    expect(impostazioni).toContain("/personalizzazione#scheda-master-mail");
  });
});
