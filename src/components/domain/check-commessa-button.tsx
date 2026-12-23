"use client";

/**
 * Check commessa on-demand: esito operativo + eventuale Forza Planning.
 */
import { useState } from "react";
import { ClipboardCheck, X } from "lucide-react";
import type { OutcomeResult } from "@/lib/domain/outcome";
import { canExecuteForcePlanning } from "@/lib/domain/force-planning";
import type { Role } from "@/lib/domain/enums";
import { OperationalOutcomeBox } from "@/components/domain/operational-outcome";
import { ForcePlanningBox } from "@/components/domain/planning-actions";
import { buttonClass } from "@/components/ui";

export function CheckCommessaButton({
  outcome,
  blockingReasons,
  projectId,
  role,
  greenLight,
  greenLightForced,
  greenLightReason,
  forcePlanningEnabled = false,
}: {
  outcome: OutcomeResult;
  blockingReasons: string[];
  projectId: string;
  role: Role;
  greenLight: boolean;
  greenLightForced?: boolean;
  greenLightReason?: string | null;
  forcePlanningEnabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const canForce = canExecuteForcePlanning(role);

  return (
    <>
      <button
        type="button"
        className={buttonClass("primario", "normale")}
        onClick={() => setOpen(true)}
      >
        <ClipboardCheck className="size-4" aria-hidden />
        Project check
        {blockingReasons.length > 0 && !greenLight ? (
          <span className="ml-1 rounded-full bg-white/20 px-1.5 text-xs font-bold">
            {blockingReasons.length}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Project check"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
              <h2 className="text-lg font-bold text-slate-900">Project check</h2>
              <button
                type="button"
                className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-slate-100"
                onClick={() => setOpen(false)}
                aria-label="Close"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="space-y-4 p-4">
              <OperationalOutcomeBox outcome={outcome} />
              <ForcePlanningBox
                projectId={projectId}
                forced={Boolean(greenLightForced)}
                forcedReason={greenLightReason}
                canForce={canForce}
                enabled={forcePlanningEnabled}
                warnings={blockingReasons}
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
