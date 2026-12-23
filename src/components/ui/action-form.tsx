"use client";

/**
 * Modulo collegato a una server action, con feedback immediato.
 * Mostra un messaggio verde in caso di salvataggio riuscito e un messaggio
 * comprensibile in caso di errore; le azioni distruttive chiedono conferma.
 */
import {
  useActionState,
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type FormEvent,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import type { ActionResult } from "@/lib/errors";
import { cn } from "@/lib/utils/cn";
import { buttonClass } from "./index";
import { parseTempPasswordMessage } from "@/lib/auth/temp-password-message";
import { TempPasswordBox } from "./temp-password-box";

export type ActionState = ActionResult | null;
export type FormAction = (
  state: ActionState,
  formData: FormData,
) => Promise<ActionResult>;

export function ActionMessage({ state }: { state: ActionState }) {
  if (!state) return null;

  if (state.ok) {
    const temp = parseTempPasswordMessage(state.message);
    if (temp) {
      return (
        <TempPasswordBox password={temp.password} userLabel={temp.userLabel} />
      );
    }
  }

  const fieldErrors =
    !state.ok && state.fieldErrors
      ? [...new Set(Object.values(state.fieldErrors))]
      : [];
  const extraErrors = fieldErrors.filter((error) => error !== state.message);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-start gap-2 rounded-lg border-2 px-3 py-2 text-sm font-medium",
        state.ok
          ? "border-emerald-300 bg-emerald-50 text-emerald-900"
          : "border-rose-300 bg-rose-50 text-rose-900",
      )}
    >
      {state.ok ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      ) : (
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      )}
      <div className="min-w-0">
        <p className="whitespace-pre-line">{state.message}</p>
        {!state.ok && state.code === "CONFLITTO_PIANIFICAZIONE" ? (
          <div className="mt-2 space-y-1 text-xs font-normal text-rose-800">
            <p>Reload Planning, change the crew or the dates, or Cancel.</p>
            {state.details &&
            typeof state.details === "object" &&
            "firstFreeSameTeam" in state.details &&
            (state.details as { firstFreeSameTeam?: { startDate: string; endDate: string } | null })
              .firstFreeSameTeam ? (
              <p>
                First free date for the same crew:{" "}
                {
                  (
                    state.details as {
                      firstFreeSameTeam: { startDate: string; endDate: string };
                    }
                  ).firstFreeSameTeam.startDate
                }{" "}
                →{" "}
                {
                  (
                    state.details as {
                      firstFreeSameTeam: { startDate: string; endDate: string };
                    }
                  ).firstFreeSameTeam.endDate
                }
              </p>
            ) : null}
          </div>
        ) : null}
        {extraErrors.length > 0 ? (
          <ul className="mt-1 list-disc pl-4">
            {extraErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

export function SubmitButton({
  children,
  variant = "primario",
  size = "normale",
  className,
  confirmMessage,
  name,
  value,
  onClick,
  ...rest
}: {
  children: ReactNode;
  variant?: "primario" | "secondario" | "pericolo" | "successo" | "neutro";
  size?: "piccolo" | "normale" | "grande";
  className?: string;
  confirmMessage?: string;
  name?: string;
  value?: string;
} & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "type" | "name" | "value" | "children"
>) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-busy={pending}
      className={buttonClass(variant, size, className)}
      onClick={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      {...rest}
    >
      {pending ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : null}
      {pending ? "Saving..." : children}
    </button>
  );
}

export function ActionForm({
  action,
  children,
  className,
  messagePosition = "sopra",
  id,
  resetOnSuccess = false,
  preserveOnFailure = false,
  onSuccess,
  onSubmit,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  messagePosition?: "sopra" | "sotto";
  id?: string;
  /** Svuota i campi dopo un salvataggio riuscito: utile per i moduli "aggiungi". */
  resetOnSuccess?: boolean;
  /** Keep entered values when the server action returns a validation error. */
  preserveOnFailure?: boolean;
  /** Callback dopo salvataggio ok (es. ricarica Scheda di lavoro). */
  onSuccess?: (state: ActionResult) => void | Promise<void>;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(action, null);
  const formRef = useRef<HTMLFormElement>(null);
  const stateRef = useRef<ActionState>(state);
  const router = useRouter();
  const handledOk = useRef<ActionState>(null);
  stateRef.current = state;

  useEffect(() => {
    if (!state?.ok || handledOk.current === state) return;
    handledOk.current = state;
    if (resetOnSuccess) {
      formRef.current?.reset();
    }
    // Allinea ProgressBar / summary server-rendered dopo il salvataggio.
    router.refresh();
    onSuccess?.(state);
  }, [resetOnSuccess, state, router, onSuccess]);

  return (
    <form
      ref={formRef}
      id={id}
      action={formAction}
      className={cn("space-y-4", className)}
      onSubmit={onSubmit}
      onReset={(event) => {
        if (preserveOnFailure && !stateRef.current?.ok) {
          event.preventDefault();
        }
      }}
    >
      {messagePosition === "sopra" ? <ActionMessage state={state} /> : null}
      {children}
      {messagePosition === "sotto" ? <ActionMessage state={state} /> : null}
    </form>
  );
}

/**
 * Modulo compatto per un'unica azione rapida (es. "Conferma pronto").
 * I dati fissi vengono passati come campi nascosti.
 */
export function QuickActionForm({
  action,
  hidden,
  children,
  className,
  confirmMessage,
  variant = "secondario",
  size = "piccolo",
  title,
}: {
  action: FormAction;
  hidden: Record<string, string>;
  children: ReactNode;
  className?: string;
  confirmMessage?: string;
  variant?: "primario" | "secondario" | "pericolo" | "successo" | "neutro";
  size?: "piccolo" | "normale" | "grande";
  title?: string;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(action, null);
  const router = useRouter();

  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);

  return (
    <form action={formAction} className={cn("inline-flex flex-col gap-1", className)}>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SubmitButton variant={variant} size={size} confirmMessage={confirmMessage}>
        <span title={title}>{children}</span>
      </SubmitButton>
      {state?.ok ? <ActionMessage state={state} /> : null}
      {state && !state.ok ? (
        <span className="max-w-64 text-xs font-medium text-rose-700">
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
