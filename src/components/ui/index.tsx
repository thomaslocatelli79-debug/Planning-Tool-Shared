/**
 * Kit di componenti dell'interfaccia.
 *
 * Componenti server-side per impostazione predefinita, accessibili
 * (etichette collegate, aria-*, focus visibile), pensati per pulsanti grandi
 * e uso da touch screen.
 */
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import Link from "next/link";
import type { Tone } from "@/lib/domain/enums";
import { cn } from "@/lib/utils/cn";
import { TONE_BADGE, TONE_BAR, TONE_DOT, TONE_PANEL } from "./tone";

// -----------------------------------------------------------------------------
// Pulsanti
// -----------------------------------------------------------------------------

type ButtonVariant = "primario" | "secondario" | "pericolo" | "successo" | "neutro";
type ButtonSize = "normale" | "grande" | "piccolo";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primario:
    "bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 border-transparent",
  secondario:
    "bg-white text-slate-800 hover:bg-slate-50 border-slate-300 active:bg-slate-100",
  pericolo: "bg-rose-600 text-white hover:bg-rose-700 border-transparent",
  successo: "bg-emerald-600 text-white hover:bg-emerald-700 border-transparent",
  neutro: "bg-slate-700 text-white hover:bg-slate-800 border-transparent",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  piccolo: "min-h-9 px-3 py-1.5 text-sm",
  normale: "min-h-11 px-4 py-2 text-base",
  grande: "min-h-14 px-6 py-3 text-lg",
};

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 rounded-lg border font-semibold shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60";

export function buttonClass(
  variant: ButtonVariant = "primario",
  size: ButtonSize = "normale",
  className?: string,
): string {
  return cn(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className);
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({
  variant = "primario",
  size = "normale",
  className,
  ...props
}: ButtonProps) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  href,
  variant = "primario",
  size = "normale",
  className,
  children,
  prefetch,
  "data-testid": testId,
}: {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: ReactNode;
  prefetch?: boolean;
  "data-testid"?: string;
}) {
  return (
    <Link
      href={href}
      prefetch={prefetch}
      className={buttonClass(variant, size, className)}
      data-testid={testId}
    >
      {children}
    </Link>
  );
}

// -----------------------------------------------------------------------------
// Contenitori
// -----------------------------------------------------------------------------

export function Card({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        "rounded-xl border border-slate-200 bg-white shadow-sm",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 sm:text-lg">
          {icon}
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        ) : null}
      </div>
      {action ? <div className="flex shrink-0 gap-2">{action}</div> : null}
    </div>
  );
}

export function CardBody({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn("px-4 py-4 sm:px-5", className)}>{children}</div>;
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  breadcrumb?: ReactNode;
}) {
  return (
    <header className="mb-5">
      {breadcrumb}
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1>{title}</h1>
          {description ? (
            <p className="mt-1 max-w-3xl text-sm text-slate-600 sm:text-base">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}

export function Breadcrumb({
  items,
}: {
  items: Array<{ label: string; href?: string }>;
}) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`} className="flex items-center gap-1">
            {index > 0 ? <span aria-hidden="true">/</span> : null}
            {item.href ? (
              <Link href={item.href} className="underline hover:text-brand-700">
                {item.label}
              </Link>
            ) : (
              <span className="font-medium text-slate-800">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

// -----------------------------------------------------------------------------
// Indicatori di stato
// -----------------------------------------------------------------------------

export function Badge({
  tone = "grigio",
  children,
  icon,
  className,
  title,
}: {
  tone?: Tone;
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ring-1 ring-inset",
        TONE_BADGE[tone],
        className,
      )}
    >
      {icon ?? <span aria-hidden="true" className={cn("size-2 rounded-full", TONE_DOT[tone])} />}
      <span>{children}</span>
    </span>
  );
}

export function Panel({
  tone = "grigio",
  title,
  children,
  icon,
  className,
}: {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("rounded-xl border-2 p-4", TONE_PANEL[tone], className)}
      role="status"
    >
      {title ? (
        <p className="flex items-center gap-2 text-base font-bold sm:text-lg">
          {icon}
          {title}
        </p>
      ) : null}
      {children ? <div className="mt-2 text-sm">{children}</div> : null}
    </div>
  );
}

export function ProgressBar({
  value,
  tone = "verde",
  label,
}: {
  value: number;
  tone?: Tone;
  label: string;
}) {
  const actual = Math.max(0, Math.round(value));
  const safe = Math.min(100, actual);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
        <span>{label}</span>
        <span>{actual}%</span>
      </div>
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuenow={actual}
        aria-valuemin={0}
        aria-valuemax={Math.max(100, actual)}
        aria-label={label}
      >
        <div className={cn("h-full rounded-full", TONE_BAR[tone])} style={{ width: `${safe}%` }} />
      </div>
    </div>
  );
}

export function StatItem({
  label,
  value,
  hint,
  tone,
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: Tone;
  href?: string;
}) {
  const content = (
    <>
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p className="mt-1 flex items-baseline gap-2 text-2xl font-bold text-slate-900">
        {tone ? (
          <span aria-hidden="true" className={cn("size-3 rounded-full", TONE_DOT[tone])} />
        ) : null}
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-brand-600 hover:bg-brand-50"
      >
        {content}
      </Link>
    );
  }
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      {content}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center">
      <p className="text-base font-semibold text-slate-800">{title}</p>
      {description ? (
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">{description}</p>
      ) : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function InfoRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:gap-3">
      <dt className="w-56 shrink-0 text-sm font-medium text-slate-600">{label}</dt>
      <dd className="min-w-0 text-sm text-slate-900">{children}</dd>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Campi di modulo
// -----------------------------------------------------------------------------

const FIELD_BASE =
  "block w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 disabled:bg-slate-100";

export function Field({
  label,
  htmlFor,
  required,
  optional,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  /** Shows "(optional)" only when explicitly requested. */
  optional?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  const hintId = htmlFor ? `${htmlFor}-hint` : undefined;
  const errorId = htmlFor ? `${htmlFor}-error` : undefined;
  return (
    <div className={cn("min-w-0", className)}>
      <label
        htmlFor={htmlFor}
        className="mb-1 block text-sm font-semibold text-slate-800"
      >
        {label}
        {required ? (
          <span className="ml-1 text-rose-600" title="Required field">
            *
          </span>
        ) : optional ? (
          <span className="ml-1 text-xs font-normal text-slate-400">
            (optional)
          </span>
        ) : null}
      </label>
      {children}
      {hint ? (
        <p id={hintId} className="mt-1 text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1 text-sm font-medium text-rose-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(FIELD_BASE, className)} {...props} />;
}

export function TextArea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea className={cn(FIELD_BASE, "min-h-24 py-2", className)} {...props} />
  );
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(FIELD_BASE, "pr-8", className)} {...props}>
      {children}
    </select>
  );
}

export function CheckboxField({
  name,
  label,
  defaultChecked,
  hint,
  id,
  value,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
  hint?: string;
  id?: string;
  value?: string;
}) {
  const inputId = id ?? name;
  return (
    <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
      <input
        id={inputId}
        name={name}
        type="checkbox"
        value={value}
        defaultChecked={defaultChecked}
        className="mt-0.5 size-5 rounded border-slate-400 text-brand-600 focus:ring-brand-600"
      />
      <label htmlFor={inputId} className="text-sm font-medium text-slate-800">
        {label}
        {hint ? (
          <span className="mt-0.5 block text-xs font-normal text-slate-500">
            {hint}
          </span>
        ) : null}
      </label>
    </div>
  );
}

export function FormSection({
  title,
  description,
  children,
  columns = 2,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  columns?: 1 | 2 | 3;
}) {
  const gridClass =
    columns === 1
      ? "grid-cols-1"
      : columns === 3
        ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
        : "grid-cols-1 sm:grid-cols-2";
  return (
    <fieldset className="border-t border-slate-200 pt-4 first:border-t-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <div className="mb-3">
        <h3>{title}</h3>
        {description ? (
          <p className="mt-0.5 text-sm text-slate-600">{description}</p>
        ) : null}
      </div>
      <div className={cn("grid gap-4", gridClass)}>{children}</div>
    </fieldset>
  );
}

// -----------------------------------------------------------------------------
// Tabelle responsive
// -----------------------------------------------------------------------------

type CellAlign = "left" | "center" | "right";

const CELL_ALIGN: Record<CellAlign, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

/** Tabella scorrevole in orizzontale su schermi piccoli. */
export function TableWrapper({
  children,
  caption,
}: {
  children: ReactNode;
  caption?: string;
}) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="min-w-full border-collapse text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        {children}
      </table>
    </div>
  );
}

export function Th({
  children,
  className,
  align = "left",
}: {
  children: ReactNode;
  className?: string;
  align?: CellAlign;
}) {
  return (
    <th
      scope="col"
      className={cn(
        "whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-600",
        CELL_ALIGN[align],
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  className,
  align = "left",
}: {
  children: ReactNode;
  className?: string;
  align?: CellAlign;
}) {
  return (
    <td
      className={cn(
        "border-b border-slate-100 px-3 py-2.5 align-top",
        CELL_ALIGN[align],
        className,
      )}
    >
      {children}
    </td>
  );
}
