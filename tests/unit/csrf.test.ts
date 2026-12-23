import { describe, expect, it } from "vitest";
import { checkMutatingRequestProvenance } from "@/lib/security/csrf";

describe("checkMutatingRequestProvenance", () => {
  it("accetta same-origin con Origin valido", () => {
    const result = checkMutatingRequestProvenance({
      method: "POST",
      host: "192.168.1.10:3000",
      origin: "http://192.168.1.10:3000",
      referer: null,
      secFetchSite: "same-origin",
    });
    expect(result).toEqual({ ok: true });
  });

  it("rifiuta Origin cross-site", () => {
    const result = checkMutatingRequestProvenance({
      method: "POST",
      host: "192.168.1.10:3000",
      origin: "https://evil.example",
      referer: null,
      secFetchSite: "cross-site",
    });
    expect(result.ok).toBe(false);
  });

  it("rifiuta Origin assente senza segnali affidabili", () => {
    const result = checkMutatingRequestProvenance({
      method: "POST",
      host: "127.0.0.1:3000",
      origin: null,
      referer: null,
      secFetchSite: null,
    });
    expect(result.ok).toBe(false);
  });

  it("accetta Origin assente con Sec-Fetch-Site same-origin", () => {
    const result = checkMutatingRequestProvenance({
      method: "POST",
      host: "127.0.0.1:3000",
      origin: null,
      referer: null,
      secFetchSite: "same-origin",
    });
    expect(result).toEqual({ ok: true });
  });

  it("accetta Origin assente con Referer stesso host", () => {
    const result = checkMutatingRequestProvenance({
      method: "POST",
      host: "planner.local:3000",
      origin: null,
      referer: "http://planner.local:3000/planning",
      secFetchSite: null,
    });
    expect(result).toEqual({ ok: true });
  });

  it("rifiuta Host manipolato rispetto ad ALLOWED_HOSTS", () => {
    const result = checkMutatingRequestProvenance({
      method: "POST",
      host: "evil.local:3000",
      origin: "http://evil.local:3000",
      referer: null,
      secFetchSite: "same-origin",
      allowedHosts: ["127.0.0.1:3000", "planner.local:3000"],
    });
    expect(result.ok).toBe(false);
  });

  it("GET non e' soggetto al controllo mutante", () => {
    const result = checkMutatingRequestProvenance({
      method: "GET",
      host: null,
      origin: null,
      referer: null,
      secFetchSite: null,
    });
    expect(result).toEqual({ ok: true });
  });
});
