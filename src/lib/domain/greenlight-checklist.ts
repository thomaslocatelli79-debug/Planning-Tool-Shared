/**
 * Green Light v4 — checklist esplicativa "MANCA PER GREEN LIGHT".
 */

export type GreenLightGap = {
  code: string;
  label: string;
};

export type GreenLightInput = {
  hasOfficialDates: boolean;
  hasSupplier: boolean;
  hasTeam: boolean;
  installerAccepted: boolean;
  customerAccepted: boolean;
  hsSiteAccessStatus: string;
  hsDocsStatus: string;
  accessApproved: boolean;
  readinessBlocked: boolean;
  liftingResponsibility: string;
  deliveryStatus: string;
  unloadingStatus: string;
  openBlockingIssues: number;
};

function hsPassed(status: string): boolean {
  return (
    status === "OK" ||
    status === "NON_APPLICABILE" ||
    status === "APPROVATO" ||
    status === "N_A" ||
    status === "DOC_APPROVATA" ||
    status === "AZIENDA_TECNICI_ACCREDITATI" ||
    status === "PORTALE_HS_CONFORME"
  );
}

export function listGreenLightGaps(input: GreenLightInput): GreenLightGap[] {
  const gaps: GreenLightGap[] = [];
  if (!input.hasOfficialDates) {
    gaps.push({ code: "DATES", label: "Official dates are missing" });
  }
  if (!input.hasSupplier) {
    gaps.push({ code: "SUPPLIER", label: "Supplier not assigned" });
  }
  if (!input.hasTeam) {
    gaps.push({ code: "TEAM", label: "Crew not assigned" });
  }
  // v4.1: nessuna accettazione installatore richiesta per Green Light
  if (!input.customerAccepted) {
    gaps.push({ code: "CUSTOMER", label: "Customer not yet confirmed" });
  }
  if (!hsPassed(input.hsSiteAccessStatus) || !hsPassed(input.hsDocsStatus)) {
    gaps.push({ code: "HS", label: "H&S not complete" });
  }
  if (!input.accessApproved) {
    gaps.push({ code: "ACCESS", label: "Site access not approved" });
  }
  if (input.readinessBlocked) {
    gaps.push({ code: "READINESS", label: "Readiness blocked" });
  }
  if (input.liftingResponsibility === "DA_DEFINIRE") {
    gaps.push({
      code: "LIFT",
      label: "Lifting equipment still to be defined",
    });
  }
  if (
    input.deliveryStatus === "DA_DEFINIRE" ||
    input.deliveryStatus === "DA_CONSEGNARE" ||
    !input.deliveryStatus ||
    input.unloadingStatus === "DA_DEFINIRE" ||
    !input.unloadingStatus
  ) {
    gaps.push({ code: "LOGISTICS", label: "Logistics still to be defined" });
  }
  if (input.openBlockingIssues > 0) {
    gaps.push({
      code: "ISSUES",
      label: `${input.openBlockingIssues} open issues with a planning impact`,
    });
  }
  return gaps;
}

export function canGrantGreenLight(input: GreenLightInput): boolean {
  return listGreenLightGaps(input).length === 0;
}
