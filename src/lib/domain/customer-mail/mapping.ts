import { formatDay } from "@/lib/utils/dates";
import {
  extractCustomerResponsibilities,
  formatResponsibilitySections,
  humanResponsibilityLine,
} from "./responsibilities";
import type {
  CustomerMailMilestone,
  CustomerMailSnapshot,
  PlaceholderValues,
} from "./types";

function asDay(value: Date | string | null | undefined): string {
  if (!value) return "";
  const formatted = formatDay(value);
  return formatted === "-" ? "" : formatted;
}

function bullets(items: string[]): string {
  if (items.length === 0) return "";
  return items.map((item) => `- ${item}`).join("\n");
}

/**
 * Compatibilità placeholder {{OUR_WORKS}} / {{CUSTOMER_WORKS}}.
 * La logica autoritativa è l'estrattore; qui si producono blocchi deterministici.
 */
export function mapSchedaResponsibilities(snapshot: CustomerMailSnapshot): {
  ourWorks: string[];
  customerWorks: string[];
} {
  const extracted = extractCustomerResponsibilities(snapshot);
  return {
    ourWorks: extracted.companyResponsibilities.map(humanResponsibilityLine),
    customerWorks: [
      ...extracted.customerPreparations,
      ...extracted.additionalCustomerResponsibilities,
    ].map(humanResponsibilityLine),
  };
}

export function formatWorksBlock(title: string, items: string[]): string {
  if (items.length === 0) return "";
  return `${title}\n${bullets(items)}`;
}

export function buildPlaceholderValues(
  milestone: CustomerMailMilestone,
  snapshot: CustomerMailSnapshot,
): PlaceholderValues {
  const companyLabel = snapshot.companyLabel.trim() || "Azienda";
  const values: PlaceholderValues = {
    PROJECT_ID: snapshot.projectCode.trim(),
    CUSTOMER_NAME: snapshot.customerName.trim(),
    SITE_NAME: snapshot.siteName.trim(),
    SITE_ADDRESS: snapshot.siteAddress.trim(),
    COMPANY_LABEL: companyLabel,
  };
  const contact = snapshot.customerContactName.trim();
  if (contact) values.CUSTOMER_CONTACT_NAME = contact;
  const planner = snapshot.plannerName.trim();
  if (planner) values.PLANNER_NAME = planner;
  const title = snapshot.projectTitle.trim();
  if (title) values.PROJECT_TITLE = title;
  const postSales = snapshot.postSalesEmail?.trim();
  if (postSales) values.POST_SALES_EMAIL = postSales;

  const planned = asDay(snapshot.plannedStart);

  if (milestone === "PREPLANNING") {
    if (planned) values.PREPLANNED_DATE = planned;
  }

  if (milestone === "INSTALLATION_PLANNED") {
    if (!snapshot.isPreplanning && planned) {
      values.INSTALLATION_DATE = planned;
    }
  }

  const extracted = extractCustomerResponsibilities(snapshot);
  const sections = formatResponsibilitySections({
    milestone,
    extracted,
    companyLabel,
  });
  if (sections.company) values.OUR_WORKS = sections.company;
  const customerLegacy = [sections.preparations, sections.additional]
    .filter((block) => block.trim())
    .join("\n\n");
  if (customerLegacy) values.CUSTOMER_WORKS = customerLegacy;

  const issue = snapshot.customerIssues[0];
  if (issue) {
    values.PROBLEM_DESCRIPTION = issue.description.trim();
    values.ROOT_CAUSE = issue.categoryLabel.trim();
    const action = (issue.requiredAction ?? "").trim();
    if (action) {
      values.CUSTOMER_ACTION_REQUIRED = `Azione richiesta: ${action}`;
    }
    if (issue.impactsPlanning && issue.proposedNewDate) {
      const proposed = asDay(issue.proposedNewDate);
      if (proposed) {
        values.CUSTOMER_ACTION_REQUIRED = [
          values.CUSTOMER_ACTION_REQUIRED,
          `Impatto sulla pianificazione: proposta nuova data ${proposed}.`,
        ]
          .filter(Boolean)
          .join("\n");
      } else if (!values.CUSTOMER_ACTION_REQUIRED) {
        values.CUSTOMER_ACTION_REQUIRED =
          "Impatto sulla pianificazione: è necessario un riallineamento delle date.";
      }
    } else if (issue.impactsPlanning && !values.CUSTOMER_ACTION_REQUIRED) {
      values.CUSTOMER_ACTION_REQUIRED =
        "Impatto sulla pianificazione: è necessario un riallineamento delle date.";
    }
  }

  return values;
}
