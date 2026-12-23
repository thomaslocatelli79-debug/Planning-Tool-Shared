import type { ReactNode } from "react";
import Link from "next/link";

export function PlanningFocusBanner({
  tone,
  children,
  actionHref,
  actionLabel,
}: {
  tone: "info" | "warn";
  children: ReactNode;
  actionHref?: string;
  actionLabel?: string;
}) {
  const cls =
    tone === "warn"
      ? "border-amber-300 bg-amber-50 text-amber-950"
      : "border-sky-200 bg-sky-50 text-sky-950";
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${cls}`}
      data-testid="planning-focus-banner"
      role="status"
    >
      <p>{children}</p>
      {actionHref && actionLabel ? (
        <Link
          href={actionHref}
          className="inline-flex min-h-9 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-bold"
          data-testid="planning-focus-reveal"
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}
