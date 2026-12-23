import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG_CATALOGS } from "@/lib/domain/config-catalog";
import { CUSTOMER_COMMUNICATION_LABELS } from "@/lib/domain/customer-communication";
import { DEFAULT_CUSTOMER_MAIL_TEMPLATES } from "@/lib/domain/customer-mail/defaults";
import { defaultCatalogLabelMaps } from "@/lib/domain/customer-mail/responsibilities";
import { ISSUE_CATEGORIES, PROJECT_STATUSES, ROLES } from "@/lib/domain/enums";
import {
  ISSUE_CATEGORY_LABELS,
  ISSUE_CATEGORY_MAIL_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  ROLE_LABELS,
} from "@/lib/domain/labels";
import { MATRIX_CATEGORY_LABELS } from "@/lib/domain/matrix-category";
import { ELECTRICAL_OPTIONS } from "@/lib/domain/scheda-operativa";

describe("EN-02A display labels", () => {
  it("keeps persisted status codes and shows English", () => {
    expect(Object.keys(PROJECT_STATUS_LABELS)).toEqual([...PROJECT_STATUSES]);
    expect(PROJECT_STATUS_LABELS.BOZZA).toBe("Draft");
    expect(PROJECT_STATUS_LABELS.COMPLETATA).toBe("Completed");
    expect(PROJECT_STATUS_LABELS.GREEN_LIGHT).toBe("Confirmed");
    expect(PRIORITY_LABELS.CRITICA).toBe("Critical");
    expect(Object.keys(ROLE_LABELS)).toEqual([...ROLES]);
    expect(ROLE_LABELS.INSTALLATORE).toBe("Installer");
    expect(CUSTOMER_COMMUNICATION_LABELS.ACCETTATO).toBe("Customer accepted");
    expect(MATRIX_CATEGORY_LABELS.RITORNO).toBe("Return Visit");
    expect(MATRIX_CATEGORY_LABELS.PREPLANNING).toBe("Preplanning");
  });

  it("shows English issue categories and keeps the Italian mail wording", () => {
    expect(Object.keys(ISSUE_CATEGORY_LABELS)).toEqual([...ISSUE_CATEGORIES]);
    expect(Object.keys(ISSUE_CATEGORY_MAIL_LABELS)).toEqual([...ISSUE_CATEGORIES]);
    expect(ISSUE_CATEGORY_LABELS.CLIENTE_NON_PRONTO).toBe("Customer not ready");
    expect(ISSUE_CATEGORY_MAIL_LABELS.CLIENTE_NON_PRONTO).toBe("Cliente non pronto");
    expect(ISSUE_CATEGORY_MAIL_LABELS.ACCESSO_NEGATO).toBe("Accesso negato");
  });

  it("keeps Operational Sheet presentation in English and Master Mail fallbacks in Italian", () => {
    expect(ELECTRICAL_OPTIONS.find((item) => item.code === "LINEA_ALIMENTAZIONE")?.label).toBe(
      "Electrical supply line and door-panel connection",
    );
    expect(defaultCatalogLabelMaps().electrical.LINEA_ALIMENTAZIONE).toBe(
      "Linea alimentazione elettrica e allaccio quadro portone",
    );
    expect(defaultCatalogLabelMaps().liftTypes.MULETTO_RUOTE_BIANCHE).toBe(
      "Muletto ruote bianche",
    );
  });

  it("does not translate Master Mail defaults or persisted catalog defaults", () => {
    expect(DEFAULT_CUSTOMER_MAIL_TEMPLATES.PREPLANNING.subject).toBe(
      "Programmazione installazione – {{PROJECT_ID}} – {{CUSTOMER_NAME}}",
    );
    expect(DEFAULT_CUSTOMER_MAIL_TEMPLATES.PREPLANNING.body).toContain(
      "relativo alla commessa {{PROJECT_ID}}",
    );
    expect(DEFAULT_CUSTOMER_MAIL_TEMPLATES.COMPLETION.closing).toContain("cordiali saluti");
    const electrical = DEFAULT_CONFIG_CATALOGS.find((catalog) => catalog.category === "ELECTRICAL_WORK");
    expect(electrical?.label).toBe("Predisposizioni elettriche");
    expect(electrical?.items[0]?.label).toContain("linea alimentazione");
  });
});
