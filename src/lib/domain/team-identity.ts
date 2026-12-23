/**
 * Presentazione squadra: identità primaria = azienda/fornitore.
 * I codici tecnici restano nel DB e possono comparire come secondari.
 */

export type TeamIdentityInput = {
  supplierName?: string | null;
  teamName?: string | null;
  teamCode?: string | null;
};

export type TeamIdentity = {
  primary: string;
  secondary: string | null;
};

export function teamIdentity(input: TeamIdentityInput): TeamIdentity {
  const company = input.supplierName?.trim() || "";
  const squadName = input.teamName?.trim() || "";
  const code = input.teamCode?.trim() || "";

  if (company) {
    const secondary =
      squadName && squadName !== company
        ? squadName
        : code && code !== company
          ? code
          : squadName || code || null;
    return { primary: company, secondary: secondary || null };
  }

  if (squadName) {
    return {
      primary: squadName,
      secondary: code && code !== squadName ? code : null,
    };
  }

  return { primary: code || "Squadra", secondary: null };
}

export function formatTeamIdentity(input: TeamIdentityInput): string {
  const { primary, secondary } = teamIdentity(input);
  return secondary ? `${primary} — ${secondary}` : primary;
}

export function teamIdentityLines(input: TeamIdentityInput): {
  primary: string;
  secondary: string;
} {
  const { primary, secondary } = teamIdentity(input);
  return { primary, secondary: secondary ?? "" };
}
