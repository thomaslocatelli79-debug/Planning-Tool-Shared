/**
 * Indicatori riutilizzabili di stato commessa, readiness, Green Light e
 * priorita'. Ogni indicatore mostra colore, testo e icona.
 */
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flag,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui";
import {
  asPlanningStatus,
  asPriority,
  asProjectStatus,
  asReadinessOverall,
} from "@/lib/domain/coerce";
import {
  PLANNING_STATUS_LABELS,
  PLANNING_STATUS_TONES,
  PRIORITY_LABELS,
  PRIORITY_TONES,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_TONES,
  READINESS_OVERALL_LABELS,
  READINESS_OVERALL_TONES,
} from "@/lib/domain/labels";
import { readinessTone } from "@/components/ui/tone";

export function ProjectStatusBadge({ status }: { status: string }) {
  const value = asProjectStatus(status);
  return (
    <Badge tone={PROJECT_STATUS_TONES[value]}>{PROJECT_STATUS_LABELS[value]}</Badge>
  );
}

export function PlanningStatusBadge({ status }: { status: string }) {
  const value = asPlanningStatus(status);
  return (
    <Badge tone={PLANNING_STATUS_TONES[value]} icon={<Clock className="size-3.5" />}>
      {PLANNING_STATUS_LABELS[value]}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const value = asPriority(priority);
  if (value === "NORMALE") return null;
  return (
    <Badge tone={PRIORITY_TONES[value]} icon={<Flag className="size-3.5" />}>
      Priority {PRIORITY_LABELS[value].toLowerCase()}
    </Badge>
  );
}

export function ReadinessBadge({
  percent,
  blocking,
  overall,
}: {
  percent: number;
  blocking: number;
  overall?: string;
}) {
  const tone = readinessTone(percent, blocking);
  const label =
    blocking > 0
      ? `Readiness ${percent}% - ${blocking} blocking ${blocking === 1 ? "item" : "items"}`
      : `Readiness ${percent}%`;
  return (
    <Badge
      tone={tone}
      icon={
        blocking > 0 ? (
          <AlertTriangle className="size-3.5" />
        ) : (
          <CheckCircle2 className="size-3.5" />
        )
      }
      title={
        overall
          ? READINESS_OVERALL_LABELS[asReadinessOverall(overall)]
          : undefined
      }
    >
      {label}
    </Badge>
  );
}

export function ReadinessOverallBadge({ overall }: { overall: string }) {
  const value = asReadinessOverall(overall);
  return (
    <Badge tone={READINESS_OVERALL_TONES[value]}>
      {READINESS_OVERALL_LABELS[value]}
    </Badge>
  );
}

export function GreenLightBadge({
  greenLight,
  forced,
}: {
  greenLight: boolean;
  forced?: boolean;
}) {
  if (!greenLight || !forced) return null;
  return (
    <Badge tone="giallo" icon={<ShieldCheck className="size-3.5" />}>
      Forced planning
    </Badge>
  );
}

export function IssuesBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <Badge tone="rosso" icon={<AlertTriangle className="size-3.5" />}>
      {count} {count === 1 ? "open issue" : "open issues"}
    </Badge>
  );
}

export function CustomerContactBadge({ contacted }: { contacted: boolean }) {
  return (
    <Badge
      tone={contacted ? "verde" : "giallo"}
      icon={
        contacted ? (
          <CheckCircle2 className="size-3.5" />
        ) : (
          <AlertTriangle className="size-3.5" />
        )
      }
    >
      {contacted ? "Customer contacted" : "Customer not contacted"}
    </Badge>
  );
}
