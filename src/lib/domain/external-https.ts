/**
 * Allowlist per URL aperti fuori dall'app (browser di sistema).
 * Nessun javascript:, file:, cmd: o loopback.
 */
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);

export function isLoopbackHostname(host: string): boolean {
  return LOOPBACK.has(host.trim().toLowerCase());
}

export function isAllowedExternalHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (!parsed.hostname) return false;
    if (isLoopbackHostname(parsed.hostname)) return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

export function isGoogleMapsSearchUrl(url: string): boolean {
  if (!isAllowedExternalHttpsUrl(url)) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (host !== "www.google.com" && host !== "maps.google.com") return false;
    return parsed.pathname.startsWith("/maps");
  } catch {
    return false;
  }
}
