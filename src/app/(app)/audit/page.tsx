import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import {
  Badge,
  Breadcrumb,
  buttonClass,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Field,
  PageHeader,
  Panel,
  Select,
  TableWrapper,
  Td,
  TextInput,
  Th,
} from "@/components/ui";
import { formatDateTime } from "@/lib/utils/dates";

export const metadata = { title: "Activity log" };

const PAGE_SIZE = 50;

/** Azioni piu' frequenti: bastano per filtrare senza elenchi infiniti. */
const ACTION_GROUPS = [
  { value: "ACCESSO", label: "Sign-ins" },
  { value: "UTENTE", label: "Users" },
  { value: "COMMESSA", label: "Projects" },
  { value: "PROPOSTA", label: "Proposals and counterproposals" },
  { value: "PIANIFICAZIONE", label: "Planning" },
  { value: "GREEN_LIGHT", label: "Green Light (historical)" },
  { value: "FORZA_PLANNING", label: "Force planning" },
  { value: "INSTALLER_TEAM_AVAILABILITY", label: "Installer availability" },
  { value: "READINESS", label: "Readiness" },
  { value: "PROBLEMA", label: "Issues" },
  { value: "BACKUP", label: "Backup" },
  { value: "IMPOSTAZIONE", label: "Settings" },
];

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requirePermission("audit.visualizza");
  const params = await searchParams;

  const page = Math.max(1, Number.parseInt(params.pagina ?? "1", 10) || 1);
  const query = params.q?.trim() ?? "";
  const group = params.gruppo ?? "";

  const where: Prisma.AuditLogWhereInput = {};
  const conditions: Prisma.AuditLogWhereInput[] = [];
  if (group) conditions.push({ action: { contains: group } });
  if (query) {
    conditions.push({
      OR: [
        { summary: { contains: query } },
        { userLabel: { contains: query } },
        { entityLabel: { contains: query } },
        { action: { contains: query } },
      ],
    });
  }
  if (conditions.length > 0) where.AND = conditions;

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function pageHref(target: number): string {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (group) search.set("gruppo", group);
    search.set("pagina", String(target));
    return `/audit?${search.toString()}`;
  }

  return (
    <>
      <PageHeader
        title="Activity log"
        description="History of important operations: sign-ins, changes, overrides, backups."
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Dashboard", href: "/dashboard" },
              { label: "Activity log" },
            ]}
          />
        }
      />

      <Panel tone="blu" title="Read only">
        The log cannot be edited or deleted from the interface: it is there to
        reconstruct what happened and who acted.
      </Panel>

      <Card className="mt-4">
        <CardBody>
          <form method="get" className="grid gap-3 sm:grid-cols-3">
            <Field label="Search" htmlFor="q" hint="User, project, description.">
              <TextInput id="q" name="q" defaultValue={query} placeholder="e.g. COM-2026" />
            </Field>
            <Field label="Operation type" htmlFor="gruppo">
              <Select id="gruppo" name="gruppo" defaultValue={group}>
                <option value="">All</option>
                {ACTION_GROUPS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex items-end gap-2">
              <button type="submit" className={buttonClass("primario", "normale")}>
                Filter
              </button>
              <Link href="/audit" className={buttonClass("secondario", "normale")}>
                Clear
              </Link>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card className="mt-4">
        <CardHeader
          title="Recorded operations"
          description={`${total} rows. Page ${page} of ${pageCount}.`}
        />
        <CardBody className="px-0 py-0">
          {logs.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No operations found"
                description="Try changing the filters."
              />
            </div>
          ) : (
            <TableWrapper caption="Activity log">
              <thead>
                <tr>
                  <Th>Date and time</Th>
                  <Th>User</Th>
                  <Th>Operation</Th>
                  <Th>Item</Th>
                  <Th>Description</Th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <Td className="whitespace-nowrap">{formatDateTime(log.createdAt)}</Td>
                    <Td>{log.userLabel}</Td>
                    <Td>
                      <Badge tone={log.status === "OK" ? "grigio" : "rosso"}>
                        {log.action.replaceAll("_", " ").toLowerCase()}
                      </Badge>
                    </Td>
                    <Td>{log.entityLabel ?? log.entity}</Td>
                    <Td>
                      {log.summary}
                      {log.details ? (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-xs font-semibold text-brand-700">
                            Details
                          </summary>
                          <pre className="mt-1 max-w-lg overflow-x-auto rounded bg-slate-50 p-2 text-xs text-slate-700">
                            {log.details}
                          </pre>
                        </details>
                      ) : null}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrapper>
          )}
        </CardBody>
      </Card>

      {pageCount > 1 ? (
        <nav
          aria-label="Log pages"
          className="mt-4 flex items-center justify-between gap-2"
        >
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className={buttonClass("secondario", "normale")}>
              Previous page
            </Link>
          ) : (
            <span />
          )}
          {page < pageCount ? (
            <Link href={pageHref(page + 1)} className={buttonClass("secondario", "normale")}>
              Next page
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </>
  );
}
