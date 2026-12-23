"use server";

/**
 * Filtri dell'elenco commesse.
 * I valori scelti restano attivi per tutta la sessione del browser: vengono
 * salvati in un cookie non persistente e riapplicati aprendo /commesse.
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PROJECT_FILTERS_COOKIE } from "@/lib/constants";

const FILTER_KEYS = [
  "q",
  "vista",
  "squadra",
  "fornitore",
  "planner",
  "regione",
  "macroArea",
  "stato",
  "priorita",
  "dal",
  "al",
] as const;

function buildQuery(formData: FormData): string {
  const params = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = formData.get(key);
    if (typeof value === "string" && value.trim() !== "") {
      params.set(key, value.trim());
    }
  }
  return params.toString();
}

export async function applyProjectFiltersAction(formData: FormData): Promise<void> {
  const query = buildQuery(formData);
  const store = await cookies();
  store.set(PROJECT_FILTERS_COOKIE, query, { path: "/", httpOnly: true, sameSite: "lax" });
  redirect(query ? `/commesse?${query}` : "/commesse?vista=tutte");
}

export async function clearProjectFiltersAction(): Promise<void> {
  const store = await cookies();
  store.delete(PROJECT_FILTERS_COOKIE);
  redirect("/commesse?vista=tutte");
}
