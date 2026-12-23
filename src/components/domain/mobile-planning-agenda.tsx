"use client";

/**
 * Vista mobile semplificata: agenda per giorno / squadra + Scheda di lavoro.
 */
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { enGB } from "date-fns/locale";
import type { MatrixBlock, MatrixData } from "@/lib/services/matrix";
import type { WorkCardData } from "@/lib/services/work-card";
import { fetchWorkCardAction } from "@/app/actions/work-card";
import { WorkCard } from "@/components/domain/work-card";
import { cn } from "@/lib/utils/cn";

function asDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function dayKey(value: Date | string): string {
  const d = asDate(value);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const CAT_BG: Record<string, string> = {
  PREPLANNING: "border-l-amber-500 bg-amber-100",
  ATTESA_INSTALLATORE: "border-l-amber-700 bg-amber-200",
  PROPOSTA: "border-l-sky-500 bg-sky-100",
  ATTESA_CLIENTE: "border-l-sky-400 bg-sky-50",
  DA_VERIFICARE: "border-l-orange-600 bg-orange-100",
  CONFERMATO: "border-l-emerald-600 bg-emerald-100",
  GREEN_LIGHT: "border-l-emerald-800 bg-emerald-200",
  A_RISCHIO: "border-l-orange-600 bg-orange-100",
  RITORNO: "border-l-rose-700 bg-rose-100",
  SNAG: "border-l-rose-800 bg-rose-200",
  PROBLEMA: "border-l-rose-600 bg-rose-100",
  COMPLETATO: "border-l-slate-400 bg-slate-100",
  NON_DISPONIBILE: "border-l-slate-700 bg-slate-200",
};

export function MobilePlanningAgenda({
  data,
  myTeamId,
  isInstaller = false,
  initialWorkCard = null,
  deepLinkProjectId = null,
  canCambiaPlanning = false,
  canOverride = false,
  canManageReturns = false,
  canPrepareCustomerMail = false,
}: {
  data: MatrixData;
  myTeamId?: string | null;
  isInstaller?: boolean;
  initialWorkCard?: WorkCardData | null;
  /** Deep-link solo mobile (desktop usa la matrice). */
  deepLinkProjectId?: string | null;
  canCambiaPlanning?: boolean;
  canOverride?: boolean;
  canManageReturns?: boolean;
  canPrepareCustomerMail?: boolean;
}) {
  const [dayIndex, setDayIndex] = useState(() => {
    const idx = data.days.findIndex((d) => d.isToday);
    return idx >= 0 ? idx : 0;
  });
  const [teamFilter, setTeamFilter] = useState(myTeamId ?? "");
  const [workCard, setWorkCard] = useState<WorkCardData | null>(
    initialWorkCard,
  );
  const [selected, setSelected] = useState<MatrixBlock | null>(null);

  useEffect(() => {
    if (initialWorkCard) setWorkCard(initialWorkCard);
  }, [initialWorkCard]);

  // Deep-link mobile: carica la Scheda solo sotto breakpoint lg.
  useEffect(() => {
    if (!deepLinkProjectId) return;
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    let cancelled = false;
    void (async () => {
      const result = await fetchWorkCardAction(deepLinkProjectId);
      if (!cancelled && result.ok) setWorkCard(result.data);
    })();
    return () => {
      cancelled = true;
    };
  }, [deepLinkProjectId]);

  const day = data.days[dayIndex] ?? data.days[0];
  const dayBlocks = useMemo(() => {
    if (!day) return [] as MatrixBlock[];
    const dayIso = day.iso;
    return data.blocks
      .filter(
        (b) =>
          dayKey(b.startDate) <= dayIso &&
          dayKey(b.endDate) >= dayIso &&
          (!teamFilter || b.teamId === teamFilter),
      )
      .sort((a, b) => (a.teamCode ?? "").localeCompare(b.teamCode ?? ""));
  }, [data.blocks, day, teamFilter]);

  const byTeam = useMemo(() => {
    const map = new Map<string, MatrixBlock[]>();
    for (const block of dayBlocks) {
      const key = block.teamCode ?? "Without a crew";
      const list = map.get(key) ?? [];
      list.push(block);
      map.set(key, list);
    }
    return [...map.entries()];
  }, [dayBlocks]);

  async function openCard(projectId: string, block?: MatrixBlock) {
    if (block?.kind === "AVAILABILITY") return;
    if (block) setSelected(block);
    else setSelected(null);
    const result = await fetchWorkCardAction(projectId);
    if (result.ok) setWorkCard(result.data);
  }

  if (!day) {
    return <p className="text-sm text-slate-600">No days in this period.</p>;
  }

  return (
    <div className="space-y-3 lg:hidden">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-semibold"
          disabled={dayIndex <= 0}
          onClick={() => setDayIndex((i) => Math.max(0, i - 1))}
        >
          ←
        </button>
        <div className="text-center">
          <div className="font-bold text-slate-900">
            {format(asDate(day.date), "EEEE d MMMM", { locale: enGB })}
          </div>
          {day.isToday ? (
            <span className="text-xs font-semibold text-sky-700">Today</span>
          ) : null}
        </div>
        <button
          type="button"
          className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-semibold"
          disabled={dayIndex >= data.days.length - 1}
          onClick={() =>
            setDayIndex((i) => Math.min(data.days.length - 1, i + 1))
          }
        >
          →
        </button>
      </div>

      <label className="block text-sm">
        <span className="font-medium text-slate-700">Crew filter</span>
        <select
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
        >
          <option value="">All</option>
          {data.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.code} — {t.name}
            </option>
          ))}
        </select>
      </label>

      <div className="flex gap-2 overflow-x-auto pb-1 text-xs">
        <QuickChip href="/da-fare" label="To-do" />
        <QuickChip href="/problemi" label="Issues" />
        <QuickChip href="/planning?vista=preplanning" label="Preplanning" />
      </div>

      {byTeam.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          No activities on this day.
        </p>
      ) : (
        byTeam.map(([teamLabel, blocks]) => (
          <section key={teamLabel} className="space-y-2">
            <h3 className="text-sm font-bold text-slate-800">{teamLabel}</h3>
            {blocks.map((block) => (
              <button
                key={block.id}
                type="button"
                onClick={() => void openCard(block.projectId, block)}
                className={cn(
                  "block w-full rounded-xl border border-slate-200 border-l-4 p-3 text-left shadow-sm",
                  CAT_BG[block.category] ?? "border-l-slate-400 bg-white",
                )}
              >
                <div className="text-xs font-semibold uppercase">
                  {block.categoryLabel}
                </div>
                <div className="font-bold text-slate-900">{block.projectCode}</div>
                <div className="text-sm text-slate-700">
                  {block.customerName} · {block.city}
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  {block.technicians} tecnici · {block.durationDays}g
                </div>
              </button>
            ))}
          </section>
        ))
      )}

      {workCard ? (
        <WorkCard
          key={[
            workCard.projectId,
            selected?.id ?? "",
            selected?.returnVisitId ?? "",
            workCard.customerCommunicationStatus,
            workCard.plannedStart?.toString() ?? "",
            workCard.teamId ?? "",
            workCard.supplierId ?? "",
            workCard.durationDays ?? "",
            workCard.simplifiedReadinessResult,
            workCard.pendingProposal?.id ?? "",
            workCard.hasCustomerCausedOpenIssue ? "1" : "0",
          ].join("|")}
          data={workCard}
          isInstaller={isInstaller}
          canCambiaPlanning={canCambiaPlanning}
          canOverride={canOverride}
          canManageReturns={canManageReturns}
          canPrepareCustomerMail={canPrepareCustomerMail}
          returnVisit={selected?.kind === "RETURN" ? selected : null}
          onClose={() => {
            setWorkCard(null);
            setSelected(null);
          }}
          onUpdated={() => openCard(workCard.projectId, selected ?? undefined)}
        />
      ) : null}
    </div>
  );
}

function QuickChip({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-10 shrink-0 items-center rounded-lg bg-[var(--color-navy)] px-3 font-semibold text-white"
    >
      {label}
    </Link>
  );
}
