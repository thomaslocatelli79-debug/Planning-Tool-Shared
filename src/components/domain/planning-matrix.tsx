"use client";

/**
 * Planning Matrix desktop: righe = giorni, colonne = squadre.
 * Blocchi multi-giorno, sticky headers, legenda e Scheda di lavoro v3.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  Check,
  CheckCircle2,
  Flag,
  Phone,
  RotateCcw,
  Search,
  Send,
  Wrench,
} from "lucide-react";
import type { MatrixBlock, MatrixData } from "@/lib/services/matrix";
import type { WorkCardData } from "@/lib/services/work-card";
import {
  MATRIX_CATEGORY_LABELS,
  MATRIX_LEGEND_CATEGORIES,
  type MatrixCategory,
} from "@/lib/domain/matrix-category";
import { cn } from "@/lib/utils/cn";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { createQuickPreplanningAction, createCapacityBlockAction, createReturnVisitAction, cancelReturnVisitAction, removeCapacityBlockAction } from "@/app/actions/matrix";
import { fetchWorkCardAction } from "@/app/actions/work-card";
import { WorkCard } from "@/components/domain/work-card";
import {
  CambiaPlanningPanel,
  CambiaPlanningTrigger,
} from "@/components/domain/cambia-planning-panel";
import {
  CAPACITY_BLOCK_CATEGORIES,
  CAPACITY_BLOCK_CELL_CLASS,
  type CapacityBlockCategory,
} from "@/lib/domain/capacity-blocks";
import { ISSUE_CATEGORIES } from "@/lib/domain/enums";
import { ISSUE_CATEGORY_LABELS } from "@/lib/domain/labels";
import {
  beginMatrixDrag,
  endMatrixDrag,
  isDraggableMatrixBlock,
  planningTargetFromDrag,
  readMatrixDragPayload,
  serializeMatrixDragPayload,
  shouldIgnoreClickAfterMatrixDrag,
  writeMatrixDragPayload,
} from "@/lib/domain/matrix-dnd";
import {
  resolvePlanningEntityFromMatrixBlock,
  translateInclusiveRange,
} from "@/lib/domain/planning-entity";

function asDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

/** Chiave giorno in fuso locale (evita lo shift UTC di toISOString). */
function dayKey(value: Date | string): string {
  const d = asDate(value);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const CATEGORY_STYLES: Record<MatrixCategory, string> = {
  PREPLANNING:
    "bg-[var(--color-preplanning)] text-amber-950 border-amber-600",
  ATTESA_INSTALLATORE:
    "bg-[var(--color-preplanning)] text-amber-950 border-amber-600",
  PROPOSTA: "bg-[var(--color-proposal)] text-sky-950 border-sky-600",
  ATTESA_CLIENTE:
    "bg-[var(--color-waiting-customer)] text-sky-950 border-sky-400",
  DA_VERIFICARE:
    "bg-[var(--color-to-verify)] text-orange-950 border-orange-600",
  CONFERMATO:
    "bg-[var(--color-confirmed)] text-emerald-950 border-emerald-700",
  GREEN_LIGHT:
    "bg-[var(--color-green-light)] text-white border-emerald-900",
  A_RISCHIO: "bg-orange-300 text-orange-950 border-orange-600",
  RITORNO: "bg-[var(--color-return)] text-white border-rose-800",
  SNAG: "bg-[var(--color-snag)] text-white border-rose-950",
  PROBLEMA: "bg-rose-400 text-white border-rose-700",
  NON_DISPONIBILE:
    "bg-slate-600 text-white border-slate-800 bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,rgba(255,255,255,0.15)_4px,rgba(255,255,255,0.15)_8px)]",
  COMPLETATO: "bg-[var(--color-completed)] text-slate-700 border-slate-400",
};

const CATEGORY_ICONS: Record<MatrixCategory, ReactNode> = {
  PREPLANNING: <CalendarClock className="size-3.5 shrink-0" aria-hidden />,
  ATTESA_INSTALLATORE: <CalendarClock className="size-3.5 shrink-0" aria-hidden />,
  PROPOSTA: <Send className="size-3.5 shrink-0" aria-hidden />,
  ATTESA_CLIENTE: <Phone className="size-3.5 shrink-0" aria-hidden />,
  DA_VERIFICARE: <Search className="size-3.5 shrink-0" aria-hidden />,
  CONFERMATO: <Check className="size-3.5 shrink-0" aria-hidden />,
  GREEN_LIGHT: <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />,
  A_RISCHIO: <AlertTriangle className="size-3.5 shrink-0" aria-hidden />,
  RITORNO: <RotateCcw className="size-3.5 shrink-0" aria-hidden />,
  SNAG: <Wrench className="size-3.5 shrink-0" aria-hidden />,
  PROBLEMA: <AlertTriangle className="size-3.5 shrink-0" aria-hidden />,
  NON_DISPONIBILE: <Ban className="size-3.5 shrink-0" aria-hidden />,
  COMPLETATO: <Flag className="size-3.5 shrink-0" aria-hidden />,
};

const CAPACITY_DOT: Record<string, string> = {
  verde: "bg-emerald-500",
  giallo: "bg-amber-500",
  rosso: "bg-rose-500",
  grigio: "bg-slate-400",
};

type ProjectOption = { id: string; code: string; title: string; supplierId: string | null };
type TeamOption = { id: string; code: string; name: string; supplierId: string };

export function PlanningMatrixBoard({
  data,
  projects,
  canCreate,
  selectedProjectId,
  focusDate,
  focusTeamId,
  focusProjectId,
  isInstaller,
  initialWorkCard,
  canCambiaPlanning = false,
  canOverride = false,
  canManageReturns = false,
  canPrepareCustomerMail = false,
}: {
  data: MatrixData;
  projects: ProjectOption[];
  canCreate: boolean;
  selectedProjectId?: string | null;
  focusDate?: string | null;
  focusTeamId?: string | null;
  focusProjectId?: string | null;
  isInstaller: boolean;
  initialWorkCard?: WorkCardData | null;
  canCambiaPlanning?: boolean;
  canOverride?: boolean;
  canManageReturns?: boolean;
  canPrepareCustomerMail?: boolean;
}) {
  const [selected, setSelected] = useState<MatrixBlock | null>(null);
  const [workCard, setWorkCard] = useState<WorkCardData | null>(
    initialWorkCard ?? null,
  );
  const [workCardLoading, setWorkCardLoading] = useState(false);
  const [createCell, setCreateCell] = useState<{
    teamId: string;
    date: string;
  } | null>(null);
  const [dragReplan, setDragReplan] = useState<{
    block: MatrixBlock;
    teamId: string;
    date: string;
    mode: "MOVE" | "ADD_RESOURCE" | "SAME_DAY_MERGE";
  } | null>(null);
  const [mergePrompt, setMergePrompt] = useState<{
    block: MatrixBlock;
    teamId: string;
    date: string;
    occupantCodes: string;
  } | null>(null);
  const [resourcePrompt, setResourcePrompt] = useState<{
    block: MatrixBlock;
    teamId: string;
    date: string;
  } | null>(null);
  const [manualItem, setManualItem] = useState<MatrixBlock | null>(null);
  const router = useRouter();

  // Multi-planner: aggiorna matrice al focus e ogni 60s (senza WebSocket).
  useEffect(() => {
    const refresh = () => router.refresh();
    const onFocus = () => refresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, [router]);

  async function openWorkCard(projectId: string, block?: MatrixBlock) {
    if (block?.kind === "AVAILABILITY") {
      setManualItem(block);
      setWorkCard(null);
      return;
    }
    if (block) setSelected(block);
    setManualItem(null);
    setWorkCardLoading(true);
    try {
      const result = await fetchWorkCardAction(projectId);
      if (result.ok) {
        setWorkCard(result.data);
      } else {
        console.error(result.message);
      }
    } finally {
      setWorkCardLoading(false);
    }
  }

  useEffect(() => {
    if (initialWorkCard) setWorkCard(initialWorkCard);
  }, [initialWorkCard]);

  useEffect(() => {
    if (!focusDate || !focusTeamId) return;
    const root = document.querySelector(
      '[aria-label="Planning matrix of days by crew"]',
    );
    if (!(root instanceof HTMLElement)) return;
    const cell = root.querySelector(
      `td[data-day="${focusDate}"][data-team-id="${focusTeamId}"]`,
    );
    const chip = focusProjectId
      ? cell?.querySelector(`[data-project-id="${focusProjectId}"]`) ??
        root.querySelector(
          `[data-project-id="${focusProjectId}"][data-team-id="${focusTeamId}"]`,
        )
      : null;
    const target = (chip ?? cell) as HTMLElement | null;
    if (!target) return;
    target.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
    target.setAttribute("data-planning-focus", "1");
    target.classList.add("ring-4", "ring-amber-400", "ring-offset-2");
    const timer = window.setTimeout(() => {
      target.classList.remove("ring-4", "ring-amber-400", "ring-offset-2");
      target.removeAttribute("data-planning-focus");
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [focusDate, focusTeamId, focusProjectId, data.blocks]);

  const blocksByTeamDay = useMemo(() => {
    const map = new Map<string, MatrixBlock[]>();
    for (const block of data.blocks) {
      if (!block.teamId) continue;
      for (const day of data.days) {
        const dayIso = day.iso;
        if (
          dayKey(block.startDate) <= dayIso &&
          dayKey(block.endDate) >= dayIso
        ) {
          const key = `${block.teamId}|${day.iso}`;
          const list = map.get(key) ?? [];
          list.push(block);
          map.set(key, list);
        }
      }
    }
    return map;
  }, [data.blocks, data.days]);

  const detailBlock =
    selected ??
    (selectedProjectId
      ? data.blocks.find((b) => b.projectId === selectedProjectId) ?? null
      : null);

  return (
    <div className="space-y-3">
      <MatrixLegend />

      <div
        className="overflow-auto rounded-xl border border-slate-300 bg-white shadow-sm"
        style={{ maxHeight: "min(70vh, 820px)" }}
        role="region"
        aria-label="Planning matrix of days by crew"
      >
        <table className="min-w-max border-collapse text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 top-0 z-30 min-w-[7.5rem] border-b border-r border-slate-300 bg-slate-100 px-2 py-2 text-left font-semibold text-slate-700"
              >
                Day
              </th>
              {data.teams.map((team) => (
                <th
                  key={team.id}
                  scope="col"
                  className="sticky top-0 z-20 min-w-[10.5rem] max-w-[12rem] border-b border-r border-slate-200 bg-slate-50 px-2 py-2 text-left align-top"
                >
                  <div className="flex items-start gap-1.5">
                    <span
                      className="mt-1 size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: team.color }}
                      aria-hidden
                    />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">
                        {team.supplierName || team.name}
                      </div>
                      <div className="truncate text-xs text-slate-600">
                        {team.name !== team.supplierName ? team.name : team.code}
                      </div>
                      {!isInstaller && team.code ? (
                        <div className="truncate text-[11px] text-slate-400">
                          {team.code}
                        </div>
                      ) : null}
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px]">
                        <span
                          className={cn(
                            "inline-block size-2 rounded-full",
                            CAPACITY_DOT[team.capacityTone],
                          )}
                          aria-hidden
                        />
                        <span>
                          {team.availableTechnicians} tec · {team.saturationPercent}%
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {team.baseCity} · {team.availabilityLabel}
                      </div>
                    </div>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.days.map((day) => (
              <tr
                key={day.iso}
                className={cn(
                  day.isToday && "bg-sky-50/80",
                  day.isWeekend && !day.isToday && "bg-slate-50",
                  day.isHoliday && "bg-violet-50/60",
                )}
              >
                <th
                  scope="row"
                  className={cn(
                    "sticky left-0 z-10 border-b border-r border-slate-200 bg-inherit px-2 py-1.5 text-left font-medium",
                    day.isToday && "bg-sky-100",
                  )}
                >
                  <div className="text-slate-900">
                    {day.weekday} {day.label}
                  </div>
                  {day.isToday ? (
                    <span className="text-[11px] font-semibold text-sky-800">
                      Oggi
                    </span>
                  ) : null}
                  {day.isHoliday ? (
                    <span className="block text-[11px] text-violet-800">
                      {day.holidayName}
                    </span>
                  ) : null}
                </th>
                {data.teams.map((team) => {
                  const cellBlocks =
                    blocksByTeamDay.get(`${team.id}|${day.iso}`) ?? [];
                  return (
                    <td
                      key={`${team.id}-${day.iso}`}
                      data-day={day.iso}
                      data-team-id={team.id}
                      className="border-b border-r border-slate-100 p-1 align-top"
                      onDragOver={(e) => {
                        if (!canCambiaPlanning) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                      }}
                      onDragEnter={(e) => {
                        if (!canCambiaPlanning) return;
                        e.preventDefault();
                      }}
                      onDrop={(e) => {
                        if (!canCambiaPlanning) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const parsed = readMatrixDragPayload(e.dataTransfer);
                        if (!parsed?.id || !isDraggableMatrixBlock(parsed)) return;
                        const entity = planningTargetFromDrag(parsed);
                        if (!entity) return;
                        const source =
                          data.blocks.find((b) => b.id === parsed.id) ??
                          (parsed as unknown as MatrixBlock);
                        const isMain =
                          entity.targetType === "MAIN_ASSIGNMENT";
                          const occupants = cellBlocks.filter(
                            (b) =>
                              b.kind !== "AVAILABILITY" &&
                              b.id !== source.id &&
                              b.projectId !== source.projectId,
                          );
                          if (isMain && occupants.length > 0) {
                            setMergePrompt({
                              block: source,
                              teamId: team.id,
                              date: day.iso,
                              occupantCodes: occupants
                                .map((b) => b.projectCode)
                                .join(", "),
                            });
                            return;
                          }
                          if (
                            isMain &&
                            source.kind === "ASSIGNMENT" &&
                            source.teamId &&
                            source.teamId !== team.id
                          ) {
                            setResourcePrompt({
                              block: source,
                              teamId: team.id,
                              date: day.iso,
                            });
                            return;
                          }
                          setDragReplan({
                            block: source,
                            teamId: team.id,
                            date: day.iso,
                            mode: "MOVE",
                          });
                      }}
                    >
                      <div className="flex min-h-12 flex-col gap-1">
                        {cellBlocks.map((block) => (
                          <MatrixBlockChip
                            key={block.id}
                            block={block}
                            continuation={dayKey(block.startDate) !== day.iso}
                            draggable={
                              canCambiaPlanning &&
                              isDraggableMatrixBlock(block)
                            }
                            onSelect={() =>
                              void openWorkCard(block.projectId, block)
                            }
                            selected={
                              workCard?.projectId === block.projectId ||
                              detailBlock?.id === block.id ||
                              Boolean(
                                focusProjectId === block.projectId &&
                                  focusTeamId === block.teamId &&
                                  focusDate &&
                                  dayKey(block.startDate) <= focusDate &&
                                  dayKey(block.endDate) >= focusDate,
                              )
                            }
                          />
                        ))}
                        {cellBlocks.length === 0 && canCreate ? (
                          <button
                            type="button"
                            className="min-h-10 rounded border border-dashed border-slate-300 text-[11px] text-slate-500 hover:border-brand-500 hover:bg-brand-50 hover:text-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
                            onClick={() =>
                              setCreateCell({ teamId: team.id, date: day.iso })
                            }
                            aria-label={`Create preplanning ${team.code} on ${day.label}`}
                          >
                            +
                          </button>
                        ) : null}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data.unassigned.length > 0 ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
          <h3 className="text-sm font-semibold text-amber-950">
            Without a crew ({data.unassigned.length})
          </h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {data.unassigned.map((block) => (
              <MatrixBlockChip
                key={block.id}
                block={block}
                onSelect={() => void openWorkCard(block.projectId, block)}
                selected={
                  workCard?.projectId === block.projectId ||
                  detailBlock?.id === block.id
                }
              />
            ))}
          </div>
        </div>
      ) : null}

      {workCardLoading && !workCard ? (
        <aside className="fixed inset-y-0 right-0 z-40 w-full max-w-lg border-l bg-white p-4 shadow-2xl">
          <p className="text-sm text-slate-600">Opening work card…</p>
        </aside>
      ) : null}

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
          onUpdated={() => openWorkCard(workCard.projectId, selected ?? undefined)}
        />
      ) : null}

      {createCell && canCreate ? (
        <QuickCreatePanel
          teamId={createCell.teamId}
          date={createCell.date}
          projects={projects}
          teams={data.teams.map((t) => ({
            id: t.id,
            code: t.code,
            name: t.name,
            supplierId: t.supplierId,
          }))}
          onClose={() => setCreateCell(null)}
        />
      ) : null}

      {dragReplan && canCambiaPlanning ? (
        <CambiaPlanningPanel
          open
          onClose={() => setDragReplan(null)}
          projectId={dragReplan.block.projectId}
          projectCode={dragReplan.block.projectCode}
          teams={data.teams.map((t) => ({
            id: t.id,
            code: t.code,
            name: t.name,
            supplierId: t.supplierId,
          }))}
          current={{
            teamId: dragReplan.block.teamId,
            teamLabel: dragReplan.block.teamCode
              ? `${dragReplan.block.teamCode} — ${dragReplan.block.teamName ?? ""}`
              : null,
            startDate: dragReplan.block.startDate,
            endDate: dragReplan.block.endDate,
            durationDays: dragReplan.block.durationDays,
            technicians: dragReplan.block.technicians,
            customerStatus: dragReplan.block.customerCommunicationStatus ?? null,
            installerConfirmed: !dragReplan.block.installerNotConfirmed,
            greenLight: dragReplan.block.greenLight,
            supplierLabel: dragReplan.block.supplierName,
          }}
          canOverride={canOverride}
          initialStartDate={dragReplan.date}
          initialEndDate={(() => {
            const translated = translateInclusiveRange(
              dragReplan.block.startDate,
              dragReplan.block.endDate,
              dragReplan.date,
              dragReplan.block.durationDays,
            );
            return addIsoDays(
              dragReplan.date,
              Math.max(0, Math.ceil(translated.durationDays) - 1),
            );
          })()}
          initialTeamId={dragReplan.teamId}
          allocationMode={
            resolvePlanningEntityFromMatrixBlock(dragReplan.block)?.targetType ===
            "MAIN_ASSIGNMENT"
              ? dragReplan.mode
              : "MOVE"
          }
          assignmentId={dragReplan.block.allocationId}
          targetType={
            resolvePlanningEntityFromMatrixBlock(dragReplan.block)?.targetType ??
            "MAIN_ASSIGNMENT"
          }
          targetId={
            resolvePlanningEntityFromMatrixBlock(dragReplan.block)?.targetId ??
            dragReplan.block.returnVisitId ??
            dragReplan.block.availabilityId ??
            dragReplan.block.allocationId ??
            null
          }
          siblingAllocations={
            resolvePlanningEntityFromMatrixBlock(dragReplan.block)?.targetType ===
            "MAIN_ASSIGNMENT"
              ? data.blocks
                  .filter(
                    (b) =>
                      b.kind === "ASSIGNMENT" &&
                      b.projectId === dragReplan.block.projectId &&
                      b.allocationId,
                  )
                  .map((b) => ({
                    id: b.allocationId!,
                    teamCode: b.teamCode ?? "",
                    teamName: b.teamName ?? "",
                    supplierName: b.supplierName,
                  }))
              : []
          }
          initialReasonCode={
            dragReplan.mode === "ADD_RESOURCE"
              ? "AGGIUNTA_RISORSA"
              : dragReplan.mode === "SAME_DAY_MERGE"
                ? "UNIONE_STESSO_GIORNO"
                : dragReplan.block.isPreplanning
                  ? "AFFINAMENTO_PREPLANNING"
                  : undefined
          }
          onSuccess={() => {
            setDragReplan(null);
            router.refresh();
          }}
        />
      ) : null}

      {manualItem ? (
        <ManualPlanningItemPanel
          block={manualItem}
          canManageReturns={canManageReturns}
          canModifyPlanning={canCambiaPlanning}
          canOverride={canOverride}
          teams={data.teams.map((t) => ({
            id: t.id,
            code: t.code,
            name: t.name,
            supplierId: t.supplierId,
          }))}
          onClose={() => setManualItem(null)}
          onOpenProject={
            manualItem.kind === "RETURN"
              ? () => {
                  const projectId = manualItem.projectId;
                  setManualItem(null);
                  void openWorkCard(projectId, manualItem);
                }
              : undefined
          }
        />
      ) : null}

      {mergePrompt ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 sm:items-center"
          role="dialog"
          aria-label="Merge activities on the same day"
          data-testid="same-day-merge-prompt"
        >
          <div className="w-full max-w-md rounded-xl bg-white p-4 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Merge the activities on the same day?
            </h2>
            <p className="mt-2 text-sm text-slate-700">
              This crew already has a project on the same day (
              {mergePrompt.occupantCodes}). Merge them on the same
              day? Both stay visible; without a merge the conflict remains
              a block.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                data-testid="same-day-merge-confirm"
                className="min-h-11 flex-1 rounded-lg bg-amber-800 font-bold text-white"
                onClick={() => {
                  setDragReplan({
                    block: mergePrompt.block,
                    teamId: mergePrompt.teamId,
                    date: mergePrompt.date,
                    mode: "SAME_DAY_MERGE",
                  });
                  setMergePrompt(null);
                }}
              >
                MERGE
              </button>
              <button
                type="button"
                className="min-h-11 flex-1 rounded-lg border border-slate-300 font-semibold"
                onClick={() => setMergePrompt(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {resourcePrompt ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 sm:items-center"
          role="dialog"
          aria-label="Move or add a crew"
          data-testid="add-resource-prompt"
        >
          <div className="w-full max-w-md rounded-xl bg-white p-4 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Same project, another crew
            </h2>
            <p className="mt-2 text-sm text-slate-700">
              Do you want to move the activity or add this crew
              without removing the first one?
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                data-testid="add-resource-confirm"
                className="min-h-11 rounded-lg bg-brand-800 font-bold text-white"
                onClick={() => {
                  setDragReplan({
                    block: resourcePrompt.block,
                    teamId: resourcePrompt.teamId,
                    date: resourcePrompt.date,
                    mode: "ADD_RESOURCE",
                  });
                  setResourcePrompt(null);
                }}
              >
                Add crew
              </button>
              <button
                type="button"
                className="min-h-11 rounded-lg border border-slate-300 font-semibold"
                onClick={() => {
                  setDragReplan({
                    block: resourcePrompt.block,
                    teamId: resourcePrompt.teamId,
                    date: resourcePrompt.date,
                    mode: "MOVE",
                  });
                  setResourcePrompt(null);
                }}
              >
                Move
              </button>
              <button
                type="button"
                className="min-h-10 text-sm text-slate-600"
                onClick={() => setResourcePrompt(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function addIsoDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function MatrixBlockChip({
  block,
  onSelect,
  selected,
  continuation = false,
  draggable = false,
}: {
  block: MatrixBlock;
  onSelect: () => void;
  selected: boolean;
  continuation?: boolean;
  draggable?: boolean;
}) {
  const spanHint =
    block.durationDays > 1 ? ` · ${block.durationDays}g` : "";
  const label = `${MATRIX_CATEGORY_LABELS[block.category]}: ${block.projectCode} ${block.customerName} ${block.city}${spanHint}${continuation ? " (continua)" : ""}`;
  const availCat = block.availabilityCategory as CapacityBlockCategory | undefined;
  const availClass =
    block.kind === "AVAILABILITY" && availCat
      ? CAPACITY_BLOCK_CELL_CLASS[availCat]
      : null;
  const entityId =
    block.returnVisitId ?? block.availabilityId ?? block.allocationId ?? block.id;
  return (
    <button
      type="button"
      onClick={(e) => {
        if (shouldIgnoreClickAfterMatrixDrag()) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        onSelect();
      }}
      draggable={draggable}
      onDragStart={(e) => {
        if (!draggable) {
          e.preventDefault();
          return;
        }
        beginMatrixDrag();
        writeMatrixDragPayload(
          e.dataTransfer,
          serializeMatrixDragPayload(block),
        );
        e.stopPropagation();
      }}
      onDragEnd={() => {
        endMatrixDrag();
      }}
      data-project-id={block.projectId}
      data-project-code={block.projectCode}
      data-team-id={block.teamId}
      data-kind={block.kind}
      data-return-type={block.returnType ?? ""}
      data-entity-id={entityId}
      data-target-type={
        resolvePlanningEntityFromMatrixBlock(block)?.targetType ?? ""
      }
      data-target-id={
        resolvePlanningEntityFromMatrixBlock(block)?.targetId ?? ""
      }
      data-continuation={continuation ? "1" : "0"}
      data-occupied="1"
      className={cn(
        "w-full rounded-md border-l-4 px-1.5 py-1 text-left shadow-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-700",
        availClass ?? CATEGORY_STYLES[block.category],
        continuation && "min-h-10 opacity-95",
        selected && "ring-2 ring-brand-600",
        draggable && "cursor-grab active:cursor-grabbing",
      )}
      style={
        block.teamColor
          ? { borderLeftColor: block.teamColor }
          : undefined
      }
      aria-label={label}
      title={label}
    >
      {continuation ? (
        <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide">
          {CATEGORY_ICONS[block.category]}
          <span className="truncate">{block.projectCode}</span>
          <span className="opacity-70">→</span>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide">
            {CATEGORY_ICONS[block.category]}
            <span>{block.categoryLabel}</span>
          </div>
          <div className="truncate text-xs font-bold">{block.projectCode}</div>
          {block.kind !== "AVAILABILITY" ? (
            <div className="truncate text-[11px] opacity-90">
              {block.city} · {block.customerName}
            </div>
          ) : (
            <div className="truncate text-[11px] opacity-90">
              {block.note || block.customerName}
            </div>
          )}
          <div className="text-[10px] opacity-80">
            {block.kind === "AVAILABILITY"
              ? `${block.durationDays}g occupati`
              : `${block.technicians} tec${block.durationDays > 1 ? ` · ${block.durationDays}g` : ""}${block.openIssues > 0 ? ` · ${block.openIssues} prob.` : ""}`}
          </div>
        </>
      )}
    </button>
  );
}

function QuickCreatePanel({
  teamId,
  date,
  projects,
  teams,
  onClose,
}: {
  teamId: string;
  date: string;
  projects: ProjectOption[];
  teams: TeamOption[];
  onClose: () => void;
}) {
  const initialTeam = teams.find((t) => t.id === teamId) ?? null;
  const [selectedTeamId, setSelectedTeamId] = useState(teamId);
  const [kind, setKind] = useState<"PROJECT" | "RITORNO" | "SNAG" | "OTHER">(
    "PROJECT",
  );
  const [blockCategory, setBlockCategory] = useState<CapacityBlockCategory>("FERIE");
  const selectedTeam =
    teams.find((t) => t.id === selectedTeamId) ?? initialTeam;
  const supplierId = selectedTeam?.supplierId ?? "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 sm:items-center"
      role="dialog"
      aria-label="New planning activity"
    >
      <div className="w-full max-w-lg rounded-xl bg-white p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">New activity</h2>
          <button type="button" onClick={onClose} className="text-sm text-slate-600">
            Cancel
          </button>
        </div>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            className={cn(
              "min-h-10 rounded-lg border px-2 text-sm font-semibold",
              kind === "PROJECT"
                ? "border-brand-600 bg-brand-50"
                : "border-slate-300",
            )}
            onClick={() => setKind("PROJECT")}
          >
            Project
          </button>
          <button
            type="button"
            className={cn(
              "min-h-10 rounded-lg border px-2 text-sm font-semibold",
              kind === "RITORNO"
                ? "border-rose-600 bg-rose-50"
                : "border-slate-300",
            )}
            onClick={() => setKind("RITORNO")}
          >
            Return Visit
          </button>
          <button
            type="button"
            className={cn(
              "min-h-10 rounded-lg border px-2 text-sm font-semibold",
              kind === "SNAG"
                ? "border-rose-800 bg-rose-50"
                : "border-slate-300",
            )}
            onClick={() => setKind("SNAG")}
          >
            Snag
          </button>
          <button
            type="button"
            className={cn(
              "min-h-10 rounded-lg border px-2 text-sm font-semibold",
              kind === "OTHER"
                ? "border-slate-700 bg-slate-100"
                : "border-slate-300",
            )}
            onClick={() => setKind("OTHER")}
          >
            Other / non-project
          </button>
        </div>

        {kind === "PROJECT" ? (
        <ActionForm action={createQuickPreplanningAction} className="space-y-3">
          <input type="hidden" name="status" value="PREPLANNED" />
          <input type="hidden" name="supplierId" value={supplierId} />
          <label className="block text-sm">
            <span className="font-medium">Project</span>
            <select
              name="projectId"
              required
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              defaultValue=""
            >
              <option value="" disabled>
                Cerca / seleziona…
              </option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.title}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="font-medium">Start date</span>
              <input
                type="date"
                name="startDate"
                required
                defaultValue={date}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Duration (days)</span>
              <input
                type="number"
                name="durationDays"
                min={0.5}
                step={0.5}
                defaultValue={1}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="font-medium">Crew</span>
            <select
              name="teamId"
              value={selectedTeamId}
              onChange={(e) => setSelectedTeamId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="DA_ASSEGNARE">To assign</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium">Short note (optional)</span>
            <input
              type="text"
              name="note"
              maxLength={500}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <SubmitButton>Save preplanning</SubmitButton>
        </ActionForm>
        ) : kind === "RITORNO" || kind === "SNAG" ? (
        <ActionForm action={createReturnVisitAction} className="space-y-3">
          <input type="hidden" name="type" value={kind} />
          <input type="hidden" name="teamId" value={selectedTeamId} />
          <input type="hidden" name="plannedStart" value={date} />
          <input type="hidden" name="createProblem" value="1" />
          <p className="text-sm text-slate-700">
            {kind === "SNAG"
              ? "Snag: a visit after the job for a defect or non-conformity reported by the customer."
              : "Return Visit: an extra visit because the installation was not completed (for example, missing material)."}
          </p>
          <label className="block text-sm">
            <span className="font-medium">Linked project</span>
            <select
              name="projectId"
              required
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              defaultValue=""
            >
              <option value="" disabled>
                Select a project…
              </option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium">Issue category</span>
            <select
              name="problemCategory"
              required
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              defaultValue={kind === "SNAG" ? "PROBLEMA_TECNICO" : "MATERIALE_MANCANTE"}
            >
              {ISSUE_CATEGORIES.map((code) => (
                <option key={code} value={code}>
                  {ISSUE_CATEGORY_LABELS[code] ?? code}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium">Short reason</span>
            <input
              type="text"
              name="reason"
              required
              maxLength={500}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              placeholder={
                kind === "SNAG"
                  ? "Es. cliente contesta finitura"
                  : "e.g. material missing on site"
              }
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="font-medium">Duration (days)</span>
              <input
                type="number"
                name="durationDays"
                min={0.5}
                step={0.5}
                defaultValue={1}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Technicians</span>
              <input
                type="number"
                name="technicians"
                min={1}
                defaultValue={1}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
          </div>
          <SubmitButton>
            {kind === "SNAG" ? "Create Snag" : "Create Return Visit"}
          </SubmitButton>
        </ActionForm>
        ) : (
        <ActionForm action={createCapacityBlockAction} className="space-y-3">
          <input type="hidden" name="teamId" value={selectedTeamId} />
          <label className="block text-sm">
            <span className="font-medium">Category</span>
            <select
              name="category"
              value={blockCategory}
              onChange={(e) =>
                setBlockCategory(e.target.value as CapacityBlockCategory)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              {CAPACITY_BLOCK_CATEGORIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="font-medium">Start date</span>
              <input
                type="date"
                name="startDate"
                required
                defaultValue={date}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Duration (days)</span>
              <input
                type="number"
                name="durationDays"
                min={1}
                step={1}
                defaultValue={1}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
          </div>
          {blockCategory === "ALTRO" ? (
            <label className="block text-sm">
              <span className="font-medium">Short reason</span>
              <input
                type="text"
                name="reason"
                required
                maxLength={150}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
          ) : (
            <input type="hidden" name="reason" value="" />
          )}
          <p className="text-xs text-slate-600">
            Uses the crew&apos;s capacity and blocks other planning on
            these dates. It does not create a project.
          </p>
          <SubmitButton>Save capacity block</SubmitButton>
        </ActionForm>
        )}
      </div>
    </div>
  );
}

function MatrixLegend() {
  return (
    <div
      className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
      aria-label="Matrix status legend"
    >
      {MATRIX_LEGEND_CATEGORIES.map((cat) => (
        <span
          key={cat}
          className={cn(
            "inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium",
            CATEGORY_STYLES[cat],
          )}
        >
          {CATEGORY_ICONS[cat]}
          {MATRIX_CATEGORY_LABELS[cat]}
        </span>
      ))}
    </div>
  );
}

function ManualPlanningItemPanel({
  block,
  canManageReturns,
  canModifyPlanning,
  canOverride = false,
  teams = [],
  onClose,
  onOpenProject,
}: {
  block: MatrixBlock;
  canManageReturns: boolean;
  canModifyPlanning: boolean;
  canOverride?: boolean;
  teams?: Array<{ id: string; code: string; name: string; supplierId: string }>;
  onClose: () => void;
  onOpenProject?: () => void;
}) {
  const router = useRouter();
  const isReturn = block.kind === "RETURN";
  const isSnag = block.returnType === "SNAG" || block.category === "SNAG";
  const entity = resolvePlanningEntityFromMatrixBlock(block);
  const title = isReturn
    ? isSnag
      ? "Planned Snag"
      : "Planned Return Visit"
    : block.categoryLabel || "Capacity block";
  const confirmLabel = isReturn
    ? isSnag
      ? "Do you want to cancel this Snag?"
      : "Do you want to cancel this Return Visit?"
    : "Do you want to remove this block?";
  const action = isReturn ? cancelReturnVisitAction : removeCapacityBlockAction;
  const canAct = isReturn ? canManageReturns : canModifyPlanning;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 sm:items-center"
      role="presentation"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-xl bg-white p-4 shadow-xl"
        data-testid={isReturn ? "cancel-return-panel" : "remove-capacity-block-panel"}
      >
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        <p className="mt-1 text-sm text-slate-700">
          {block.projectCode}
          {block.teamCode ? ` · ${block.teamCode}` : ""}
          {block.note ? ` — ${block.note}` : ""}
        </p>
        <p className="mt-2 text-xs text-slate-600">
          {isReturn
            ? "Cancellation frees the capacity, does not delete the original project, and stays in history and the audit log."
            : "Removes only this block. It does not change projects. Weekly installer availability is managed from Availability."}
        </p>
        {canModifyPlanning && entity && block.teamId ? (
          <div className="mt-3">
            <CambiaPlanningTrigger
              className="w-full text-sm"
              projectId={block.projectId}
              projectCode={block.projectCode}
              teams={teams}
              canOverride={canOverride}
              targetType={entity.targetType}
              targetId={entity.targetId}
              onSuccess={() => {
                onClose();
                router.refresh();
              }}
              current={{
                teamId: block.teamId,
                teamLabel: block.teamCode
                  ? `${block.teamCode}${block.teamName ? ` — ${block.teamName}` : ""}`
                  : null,
                startDate: block.startDate,
                endDate: block.endDate,
                durationDays: block.durationDays,
                technicians: block.technicians,
                customerStatus: null,
                installerConfirmed: true,
                greenLight: false,
                supplierLabel: block.supplierName,
              }}
            />
          </div>
        ) : null}
        {canAct ? (
          <ActionForm
            action={action}
            onSuccess={() => {
              onClose();
              router.refresh();
            }}
            className="mt-4 space-y-3"
          >
            {isReturn ? (
              <input type="hidden" name="returnVisitId" value={block.returnVisitId ?? ""} />
            ) : (
              <input
                type="hidden"
                name="availabilityId"
                value={block.availabilityId ?? ""}
              />
            )}
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="confirm"
                value="1"
                required
                className="mt-1"
                data-testid="manual-item-confirm"
              />
              <span>{confirmLabel}</span>
            </label>
            <SubmitButton
              data-testid={isReturn ? "cancel-return-submit" : "remove-block-submit"}
            >
              {isReturn
                ? isSnag
                  ? "Cancel Snag"
                  : "Cancel Return Visit"
                : "Remove block"}
            </SubmitButton>
          </ActionForm>
        ) : (
          <p className="mt-3 text-sm text-slate-600">
            You do not have permission to remove this item.
          </p>
        )}
        <div className="mt-3 flex gap-2">
          {onOpenProject ? (
            <button
              type="button"
              className="min-h-10 flex-1 rounded-lg border border-slate-300 text-sm font-semibold"
              onClick={onOpenProject}
            >
              Open project card
            </button>
          ) : null}
          <button
            type="button"
            className="min-h-10 flex-1 rounded-lg border border-slate-300 text-sm"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
