import { headers } from "next/headers";
import { env } from "@/lib/env";

/** Indirizzo IP del chiamante, quando disponibile (rete locale o proxy fidato). */
export async function getRequestIp(): Promise<string | null> {
  const store = await headers();
  // Solo con TRUST_PROXY=true si leggono header spoofabili (X-Forwarded-*/X-Real-IP).
  if (!env.trustProxy) {
    return null;
  }
  const forwarded = store.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return store.get("x-real-ip");
}

export async function getUserAgent(): Promise<string | null> {
  const store = await headers();
  return store.get("user-agent");
}
