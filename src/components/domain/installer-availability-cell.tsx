"use client";

import { useState } from "react";
import {
  previewInstallerAvailabilityAction,
  setInstallerTeamAvailabilityAction,
} from "@/app/actions/teams";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, buttonClass } from "@/components/ui";
import {
  INSTALLER_AVAILABILITY_ACTIONS,
  INSTALLER_AVAILABILITY_LABELS,
  type InstallerAvailabilityAction,
} from "@/lib/domain/installer-availability";
import { toDateInputValue } from "@/lib/utils/dates";
import { useRouter } from "next/navigation";

export function InstallerAvailabilityCell({
  teamId,
  teamLabel,
  weekKey,
  startDate,
  endDate,
  current,
  canEdit,
}: {
  teamId: string;
  teamLabel: string;
  weekKey: string;
  startDate: Date;
  endDate: Date;
  current: "n.d." | "ATTIVA" | "INDISPONIBILE" | "DISATTIVA" | "PARZIALE";
  canEdit: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<InstallerAvailabilityAction | null>(null);
  const [impact, setImpact] = useState<Array<{ projectCode: string; date: string }>>([]);
  const [confirmNeeded, setConfirmNeeded] = useState(false);

  const badge =
    current === "ATTIVA" ? (
      <Badge tone="verde">Active</Badge>
    ) : current === "INDISPONIBILE" ? (
      <Badge tone="rosso">No</Badge>
    ) : current === "DISATTIVA" ? (
      <Badge tone="grigio">Off</Badge>
    ) : current === "PARZIALE" ? (
      <Badge tone="giallo">Part.</Badge>
    ) : (
      <Badge tone="grigio">N/A</Badge>
    );

  if (!canEdit) {
    return <span className="inline-flex justify-center">{badge}</span>;
  }

  return (
    <>
      <button
        type="button"
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-slate-100"
        onClick={() => {
          setOpen(true);
          setAction(null);
          setConfirmNeeded(false);
          setImpact([]);
        }}
        aria-label={`Availability ${teamLabel} week ${weekKey}`}
        data-testid={`avail-cell-${teamId}-${weekKey}`}
      >
        {badge}
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 sm:items-center">
          <div className="w-full max-w-md rounded-xl bg-white p-4 shadow-xl">
            <h3 className="font-bold text-slate-900">{teamLabel}</h3>
            <p className="text-sm text-slate-600">Week {weekKey}</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {INSTALLER_AVAILABILITY_ACTIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={buttonClass(
                    action === value ? "primario" : "secondario",
                    "piccolo",
                  )}
                  onClick={async () => {
                    setAction(value);
                    if (value === "ATTIVA") {
                      setConfirmNeeded(false);
                      setImpact([]);
                      return;
                    }
                    const preview = await previewInstallerAvailabilityAction({
                      teamId,
                      weekKey,
                      startDate,
                      endDate,
                      action: value,
                    });
                    if (preview.ok && preview.impacted.length > 0) {
                      setImpact(preview.impacted);
                      setConfirmNeeded(true);
                    } else {
                      setImpact([]);
                      setConfirmNeeded(false);
                    }
                  }}
                >
                  {INSTALLER_AVAILABILITY_LABELS[value].toUpperCase()}
                </button>
              ))}
            </div>
            {confirmNeeded && impact.length > 0 ? (
              <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
                <p className="font-semibold text-amber-950">
                  This change affects {impact.length} already planned{" "}
                  {impact.length === 1 ? "activity" : "activities"}:
                </p>
                <ul className="mt-1 list-disc pl-5">
                  {impact.map((row) => (
                    <li key={`${row.projectCode}-${row.date}`}>
                      Project {row.projectCode} – {row.date}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-amber-900">
                  The projects will not be moved. The Planner will be notified.
                </p>
              </div>
            ) : null}
            {action ? (
              <ActionForm
                action={setInstallerTeamAvailabilityAction}
                onSuccess={() => {
                  setOpen(false);
                  router.refresh();
                }}
                className="mt-3"
              >
                <input type="hidden" name="teamId" value={teamId} />
                <input type="hidden" name="weekKey" value={weekKey} />
                <input type="hidden" name="startDate" value={toDateInputValue(startDate)} />
                <input type="hidden" name="endDate" value={toDateInputValue(endDate)} />
                <input type="hidden" name="action" value={action} />
                {confirmNeeded ? <input type="hidden" name="confirmImpact" value="1" /> : null}
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={buttonClass("secondario", "normale")}
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </button>
                  <SubmitButton variant={action === "ATTIVA" ? "successo" : "pericolo"}>
                    {action === "INDISPONIBILE"
                      ? "CONFIRM UNAVAILABILITY"
                      : action === "DISATTIVA"
                        ? "CONFIRM DEACTIVATION"
                        : "CONFIRM"}
                  </SubmitButton>
                </div>
              </ActionForm>
            ) : (
              <button
                type="button"
                className={`mt-3 ${buttonClass("secondario", "normale")}`}
                onClick={() => setOpen(false)}
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
