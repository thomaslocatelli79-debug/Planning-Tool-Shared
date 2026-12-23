"use client";

/**
 * Azioni stampa sulla scheda commessa.
 * CAMBIA PLANNING resta sulla Work Card / matrice, non in questa header.
 */
import { SchedaPrintActions } from "@/components/domain/scheda-print-actions";

export function ProjectPlanningActions({
  projectId,
}: {
  projectId: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SchedaPrintActions projectId={projectId} />
    </div>
  );
}
