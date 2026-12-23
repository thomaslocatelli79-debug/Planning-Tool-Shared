/**
 * Opzioni Personalizzazione attive — usate dalla Scheda Operativa / readiness.
 */
import { prisma } from "@/lib/db";
import {
  DEFAULT_CONFIG_CATALOGS,
  type ConfigCategory,
} from "@/lib/domain/config-catalog";

export type RuntimeConfigOption = {
  code: string;
  label: string;
  requiresText: boolean;
  sortOrder: number;
};

export type RuntimeMenus = Record<string, RuntimeConfigOption[]>;

/** Carica opzioni attive da DB; fallback ai default di catalogo. */
export async function loadRuntimeMenus(
  categories?: ConfigCategory[],
): Promise<RuntimeMenus> {
  const wanted =
    categories ??
    (DEFAULT_CONFIG_CATALOGS.map((c) => c.category) as ConfigCategory[]);

  const rows = await prisma.configOption.findMany({
    where: {
      deletedAt: null,
      isActive: true,
      category: { in: wanted },
    },
    orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { label: "asc" }],
    select: {
      category: true,
      code: true,
      label: true,
      requiresText: true,
      sortOrder: true,
    },
  });

  const menus: RuntimeMenus = {};
  for (const category of wanted) {
    const fromDb = rows.filter((r) => r.category === category);
    if (fromDb.length > 0) {
      menus[category] = fromDb.map((r) => ({
        code: r.code,
        label: r.label,
        requiresText: r.requiresText,
        sortOrder: r.sortOrder,
      }));
      continue;
    }
    const fallback = DEFAULT_CONFIG_CATALOGS.find((c) => c.category === category);
    menus[category] = (fallback?.items ?? []).map((item, index) => ({
      code: item.code,
      label: item.label,
      requiresText: item.requiresText ?? false,
      sortOrder: index + 1,
    }));
  }
  return menus;
}

export async function activeCodesFor(category: ConfigCategory): Promise<Set<string>> {
  const menus = await loadRuntimeMenus([category]);
  return new Set((menus[category] ?? []).map((o) => o.code));
}

export type CatalogChoice = {
  code: string;
  label: string;
  requiresText?: boolean;
};

/** Attive + eventuali valori già salvati (disattivati/legacy) per non corrompere schede storiche. */
export function mergeCatalogChoices(
  active: CatalogChoice[] | undefined,
  selected: string[] | string | null | undefined,
  fallbackLabel?: (code: string) => string,
): CatalogChoice[] {
  const list = [...(active ?? [])];
  const seen = new Set(list.map((item) => item.code));
  const values = Array.isArray(selected)
    ? selected
    : selected
      ? [selected]
      : [];
  for (const code of values) {
    const trimmed = code.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    list.push({
      code: trimmed,
      label: fallbackLabel?.(trimmed) || trimmed.replaceAll("_", " "),
    });
  }
  return list;
}
