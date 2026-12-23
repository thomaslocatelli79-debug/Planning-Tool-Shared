/**
 * Servizi di lettura e scrittura delle commesse: elenco filtrato con
 * paginazione, creazione con readiness precompilata, duplicazione.
 */
import type { Prisma } from "@prisma/client";
import { addDays } from "date-fns";
import { prisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/guard";
import { isInstallerRole } from "@/lib/domain/enums";
import { projectScopeFilter } from "@/lib/domain/permissions";
import { READINESS_TEMPLATE } from "@/lib/domain/readiness";
import { buildMapsUrl } from "@/lib/domain/geo";
import { weekEnd, weekStart } from "@/lib/utils/dates";

export const QUICK_VIEWS = [
  { key: "tutte", label: "All" },
  { key: "da-pianificare", label: "To plan" },
  { key: "richieste-modifica", label: "Change requests" },
  { key: "bloccate", label: "Blocked" },
  { key: "senza-green-light", label: "Incomplete requirements" },
  { key: "questa-settimana", label: "This week" },
  { key: "prossime-due-settimane", label: "Next two weeks" },
  { key: "in-corso", label: "In progress" },
  { key: "completate", label: "Completed" },
] as const;

export type QuickViewKey = (typeof QUICK_VIEWS)[number]["key"];

export type ProjectFilters = {
  q?: string;
  vista?: string;
  squadra?: string;
  fornitore?: string;
  planner?: string;
  regione?: string;
  macroArea?: string;
  stato?: string;
  priorita?: string;
  dal?: string;
  al?: string;
  page?: number;
  pageSize?: number;
};

const CLOSED_STATUSES = ["COMPLETATA", "ANNULLATA", "ARCHIVIATA"];

function quickViewWhere(vista: string | undefined): Prisma.ProjectWhereInput {
  const today = new Date();
  switch (vista) {
    case "da-pianificare":
      return {
        planningStatus: "NON_PIANIFICATA",
        status: { notIn: CLOSED_STATUSES },
      };
    case "richieste-modifica":
    case "attesa-azienda": // alias legacy URL
      return { planningStatus: "IN_CONTROPROPOSTA" };
    case "attesa-installatore": // alias legacy → prepianificate
      return {
        planningStatus: "PREPIANIFICATA",
        status: { notIn: CLOSED_STATUSES },
      };
    case "bloccate":
      return {
        OR: [{ blockingCount: { gt: 0 } }, { readinessStatus: "BLOCCATA" }],
        status: { notIn: CLOSED_STATUSES },
      };
    case "senza-green-light":
      return {
        greenLight: false,
        planningStatus: { in: ["CONFERMATA", "IN_CORSO"] },
      };
    case "questa-settimana":
      return {
        plannedStart: { gte: weekStart(today), lte: weekEnd(today) },
      };
    case "prossime-due-settimane":
      return {
        plannedStart: {
          gte: weekStart(today),
          lte: weekEnd(addDays(today, 14)),
        },
      };
    case "in-corso":
      return { status: "IN_CORSO" };
    case "completate":
      return { status: "COMPLETATA" };
    default:
      return {};
  }
}

export function buildProjectWhere(
  user: CurrentUser,
  filters: ProjectFilters,
): Prisma.ProjectWhereInput {
  const where: Prisma.ProjectWhereInput = {
    deletedAt: null,
    ...projectScopeFilter(user),
    ...quickViewWhere(filters.vista),
  };

  const conditions: Prisma.ProjectWhereInput[] = [];

  if (filters.q && filters.q.trim().length > 0) {
    const q = filters.q.trim();
    conditions.push({
      OR: [
        { code: { contains: q } },
        { customerName: { contains: q } },
        { city: { contains: q } },
        { title: { contains: q } },
        { contactName: { contains: q } },
        { assignedTeam: { name: { contains: q } } },
        { assignedTeam: { code: { contains: q } } },
        { planner: { fullName: { contains: q } } },
      ],
    });
  }

  if (filters.squadra) conditions.push({ assignedTeamId: filters.squadra });
  if (filters.fornitore) conditions.push({ supplierId: filters.fornitore });
  if (filters.planner) conditions.push({ plannerId: filters.planner });
  if (filters.regione) conditions.push({ region: filters.regione });
  if (filters.macroArea) conditions.push({ macroArea: filters.macroArea });
  if (filters.stato) conditions.push({ status: filters.stato });
  if (filters.priorita) conditions.push({ priority: filters.priorita });

  if (filters.dal) {
    conditions.push({ plannedEnd: { gte: new Date(filters.dal) } });
  }
  if (filters.al) {
    conditions.push({ plannedStart: { lte: new Date(filters.al) } });
  }

  if (conditions.length > 0) where.AND = conditions;
  return where;
}

export const projectListSelect = {
  id: true,
  code: true,
  title: true,
  customerName: true,
  city: true,
  province: true,
  region: true,
  macroArea: true,
  priority: true,
  status: true,
  planningStatus: true,
  readinessStatus: true,
  readinessPercent: true,
  blockingCount: true,
  greenLight: true,
  greenLightForced: true,
  plannedStart: true,
  plannedEnd: true,
  durationDays: true,
  technicians: true,
  customerTargetDate: true,
  earliestDate: true,
  latestDate: true,
  updatedAt: true,
  customerContacted: true,
  assignedTeam: { select: { id: true, code: true, name: true, color: true } },
  planner: { select: { id: true, fullName: true } },
  supplier: { select: { id: true, name: true } },
  _count: { select: { issues: { where: { status: { in: ["APERTO", "IN_GESTIONE"] } } } } },
} satisfies Prisma.ProjectSelect;

export type ProjectListItem = Prisma.ProjectGetPayload<{
  select: typeof projectListSelect;
}>;

export async function listProjects(
  user: CurrentUser,
  filters: ProjectFilters,
): Promise<{
  items: ProjectListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 20));
  const where = buildProjectWhere(user, filters);

  const [items, total] = await Promise.all([
    prisma.project.findMany({
      where,
      select: projectListSelect,
      orderBy: [
        { plannedStart: { sort: "asc", nulls: "last" } },
        { priority: "desc" },
        { updatedAt: "desc" },
      ],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.project.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

type WriteClient = Prisma.TransactionClient | typeof prisma;

/** Crea le 20 voci standard di readiness per una nuova commessa. */
export async function createReadinessChecklist(
  client: WriteClient,
  projectId: string,
): Promise<void> {
  await client.readinessItem.createMany({
    data: READINESS_TEMPLATE.map((item) => ({
      projectId,
      code: item.code,
      label: item.label,
      sortOrder: item.sortOrder,
      state: "GIALLO",
      responsibility: item.defaultResponsibility,
      isBlocking: item.isBlocking,
      restricted: item.restricted,
    })),
  });
}

export function projectMapsUrl(input: {
  siteAddress: string;
  zipCode?: string | null;
  city: string;
  province: string;
}): string {
  return buildMapsUrl(input);
}

/** Opzioni per i menu a tendina dei filtri e dei moduli. */
export async function loadFormOptions(user?: {
  role: string;
  supplierId?: string | null;
}) {
  const installerScoped =
    user &&
    isInstallerRole(user.role) &&
    Boolean(user.supplierId);
  const supplierScope = installerScoped
    ? { supplierId: user!.supplierId! }
    : {};
  const supplierIdScope = installerScoped
    ? { id: user!.supplierId! }
    : {};

  const [teams, suppliers, planners, regions] = await Promise.all([
    prisma.team.findMany({
      where: { deletedAt: null, ...supplierScope },
      select: {
        id: true,
        code: true,
        name: true,
        isActive: true,
        supplierId: true,
        defaultTechnicians: true,
      },
      orderBy: [{ isActive: "desc" }, { code: "asc" }],
    }),
    prisma.supplier.findMany({
      where: { deletedAt: null, ...supplierIdScope },
      select: { id: true, name: true, code: true, isMainInstaller: true },
      orderBy: { name: "asc" },
    }),
    installerScoped
      ? Promise.resolve([])
      : prisma.user.findMany({
          where: {
            deletedAt: null,
            isActive: true,
            role: { in: ["PLANNER", "OPERATIONS_MANAGER", "ADMIN"] },
          },
          select: { id: true, fullName: true, role: true },
          orderBy: { fullName: "asc" },
        }),
    prisma.project.findMany({
      where: { deletedAt: null, ...supplierScope },
      select: { region: true },
      distinct: ["region"],
      orderBy: { region: "asc" },
    }),
  ]);

  return {
    teams,
    suppliers,
    planners,
    regions: regions.map((row) => row.region).filter(Boolean),
  };
}
