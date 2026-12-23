/**
 * Protezione CSRF / provenienza per richieste che modificano stato.
 *
 * Regole:
 * 1. Host obbligatorio; se ALLOWED_HOSTS e' configurato, Host deve essere in lista.
 * 2. Se Origin e' presente: deve coincidere con Host.
 * 3. Se Origin e' assente: accettare solo se Referer coincide con Host,
 *    oppure Sec-Fetch-Site e' same-origin / same-site / none
 *    (mai cross-site).
 * 4. Senza Origin, senza Referer e senza Sec-Fetch affidabile: rifiutare.
 *
 * Compatibile con Next.js Server Actions (il browser invia Origin + Next-Action).
 * Operazione LAN: Host tipicamente 192.168.x.x:3000 o nome PC; Origin coincide.
 */

export type CsrfCheckInput = {
  method: string;
  host: string | null;
  origin: string | null;
  referer: string | null;
  secFetchSite: string | null;
  allowedHosts?: string[];
};

export type CsrfCheckResult =
  | { ok: true }
  | { ok: false; reason: string };

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function parseHostList(hosts: string[] | undefined): string[] {
  return (hosts ?? []).map((h) => h.trim().toLowerCase()).filter(Boolean);
}

function hostFromUrl(value: string): string | null {
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

export function isMutatingMethod(method: string): boolean {
  return MUTATING.has(method.toUpperCase());
}

export function checkMutatingRequestProvenance(
  input: CsrfCheckInput,
): CsrfCheckResult {
  if (!isMutatingMethod(input.method)) {
    return { ok: true };
  }

  const host = input.host?.toLowerCase() ?? null;
  if (!host) {
    return { ok: false, reason: "Host is missing." };
  }

  const allowed = parseHostList(input.allowedHosts);
  if (allowed.length > 0 && !allowed.includes(host)) {
    return { ok: false, reason: "Host not allowed." };
  }

  if (input.origin) {
    const originHost = hostFromUrl(input.origin);
    if (!originHost) {
      return { ok: false, reason: "Origin is not valid." };
    }
    if (originHost !== host) {
      return { ok: false, reason: "Origin does not match the host." };
    }
    return { ok: true };
  }

  // Origin assente: non affidarsi solo al cookie SameSite.
  const site = (input.secFetchSite ?? "").toLowerCase();
  if (site === "cross-site") {
    return { ok: false, reason: "Cross-site request without an Origin." };
  }

  if (input.referer) {
    const refererHost = hostFromUrl(input.referer);
    if (!refererHost) {
      return { ok: false, reason: "Referer is not valid." };
    }
    if (refererHost !== host) {
      return { ok: false, reason: "Referer does not match the host." };
    }
    return { ok: true };
  }

  if (site === "same-origin" || site === "same-site" || site === "none") {
    return { ok: true };
  }

  return {
    ok: false,
    reason:
      "Origin is missing: no Origin or Referer, and Sec-Fetch-Site is not reliable.",
  };
}
