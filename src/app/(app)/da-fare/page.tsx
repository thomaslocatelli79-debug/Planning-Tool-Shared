import Link from "next/link";
import { requireReadyUser } from "@/lib/auth/guard";
import { PRIORITY_LABELS } from "@/lib/domain/labels";
import { loadOperationalInbox, parseInboxScope } from "@/lib/services/inbox";
import { PageHeader, Badge } from "@/components/ui";

const PRIORITY_TONE: Record<string, "rosso" | "giallo" | "blu" | "grigio"> = {
  CRITICA: "rosso",
  ALTA: "giallo",
  NORMALE: "blu",
  BASSA: "grigio",
};

const TYPE_LABELS: Record<string, string> = {
  CONSULTA: "Consult",
  PREPLANNING: "Preplanning",
  RICHIESTA_MODIFICA: "Change request",
  CLIENTE: "Customer",
  READINESS: "Readiness",
  SQUADRA: "Crew",
  PROBLEMA: "Issue",
  RITORNO: "Return visit",
  GREEN_LIGHT: "Green Light",
  CONFLITTO: "Conflict",
};

export default async function DaFarePage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const user = await requireReadyUser();
  const params = await searchParams;
  const scope = parseInboxScope(params.scope);
  const { items, counts } = await loadOperationalInbox(user, scope);

  return (
    <div className="space-y-4">
      <PageHeader
        title="To-do"
        description="Only actions that need a decision. Day-to-day work stays on the Planning Matrix."
        actions={
          <Link
            href="/planning"
            className="inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-3 text-sm font-semibold text-white"
          >
            Open Planning
          </Link>
        }
      />

      <nav aria-label="To-do filter" className="inline-flex rounded-lg border border-slate-300 bg-white p-1">
        <Link
          href="/da-fare"
          aria-current={scope === "all" ? "page" : undefined}
          className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${
            scope === "all" ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          All To-Dos
        </Link>
        <Link
          href="/da-fare?scope=mine"
          aria-current={scope === "mine" ? "page" : undefined}
          className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${
            scope === "mine" ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          My To-Dos
        </Link>
      </nav>

      {items.length > 0 ? (
        <div className="flex flex-wrap gap-2 text-xs">
          {Object.entries(counts).map(([type, n]) => (
            <span
              key={type}
              className="rounded-full bg-slate-200 px-2.5 py-1 font-medium text-slate-800"
            >
              {TYPE_LABELS[type] ?? type}: {n}
            </span>
          ))}
        </div>
      ) : null}

      {items.length === 0 && scope === "mine" ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
          <p className="text-base font-semibold text-slate-900">No personal to-dos</p>
          <p className="mt-1 text-sm text-slate-700">
            No planner action is assigned to you. Unassigned, shared and operations
            tasks remain in All To-Dos.
          </p>
          <Link
            href="/da-fare"
            className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800"
          >
            Show All To-Dos
          </Link>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-6 text-center">
          <p className="text-base font-semibold text-emerald-950">
            Nothing to do
          </p>
          <p className="mt-1 text-sm text-emerald-900">
            No proposal, conflict or issue is waiting. Go back to Planning
            to create or update activities.
          </p>
          <Link
            href="/planning"
            className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white"
          >
            Go to Planning
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={PRIORITY_TONE[item.priority] ?? "grigio"}>
                      {PRIORITY_LABELS[item.priority as keyof typeof PRIORITY_LABELS] ??
                        item.priority}
                    </Badge>
                    <span className="text-xs font-semibold uppercase text-slate-500">
                      {TYPE_LABELS[item.type] ?? item.type}
                    </span>
                  </div>
                  <h2 className="mt-1 font-bold text-slate-900">{item.title}</h2>
                  <p className="text-sm text-slate-700">{item.description}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Owner: {item.ownerLabel}
                    {item.dueAt
                      ? ` · Due ${item.dueAt.toLocaleDateString("en-GB")}`
                      : ""}
                  </p>
                </div>
                <Link
                  href={item.href}
                  className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white"
                >
                  {item.actionLabel}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
