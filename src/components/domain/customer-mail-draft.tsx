"use client";

/**
 * Bozza mail cliente — copia locale, nessun invio, nessun mailto.
 */
import { useEffect, useState, useTransition } from "react";
import { Copy, Mail } from "lucide-react";
import {
  copyCustomerMailAction,
  markCustomerMailSentAction,
  prepareCustomerMailAction,
  type PreparedCustomerMail,
} from "@/app/actions/customer-mail";
import {
  applyCompletionAttachmentSentence,
  COMPLETION_ATTACHMENT_SENTENCE,
  CUSTOMER_MAIL_MILESTONES,
  CUSTOMER_MAIL_MILESTONE_LABELS,
  NO_ELIGIBLE_CUSTOMER_MAIL_MESSAGE,
  PLANNER_WARNING_HEADING,
  formatCopyAll,
  formatCopyBody,
  formatCopySubject,
  statusLabel,
  statusOnCopy,
  statusOnGenerate,
  statusOnMarkSent,
  type CustomerMailEvent,
  type CustomerMailMilestone,
} from "@/lib/domain/customer-mail";
import { cn } from "@/lib/utils/cn";

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function CustomerMailControls({
  projectId,
  pendingProblem,
  mode = "button",
}: {
  projectId: string;
  pendingProblem: boolean;
  mode?: "button" | "prompt";
}) {
  const [open, setOpen] = useState(false);
  const [preferProblem, setPreferProblem] = useState(false);

  function openDraft(fromProblem: boolean) {
    setPreferProblem(fromProblem);
    setOpen(true);
  }

  return (
    <>
      {mode === "button" ? (
        <button
          type="button"
          data-testid="customer-mail-open"
          className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md border border-sky-300 bg-white px-2.5 text-xs font-semibold text-slate-900 hover:bg-sky-50"
          onClick={() => openDraft(pendingProblem)}
        >
          <Mail className="size-3.5" aria-hidden />
          PREDISPONI MAIL CLIENTE
        </button>
      ) : pendingProblem ? (
        <div
          className="mt-2 rounded-md border border-amber-300/80 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-950"
          data-testid="customer-mail-prompt"
        >
          <span className="font-semibold">Comunicazione cliente da predisporre</span>
          <button
            type="button"
            className="ml-2 inline-flex min-h-7 items-center rounded border border-amber-700 bg-white px-2 font-bold"
            data-testid="customer-mail-prompt-open"
            onClick={() => openDraft(true)}
          >
            PREDISPONI MAIL
          </button>
        </div>
      ) : null}
      {open ? (
        <CustomerMailDraftModal
          projectId={projectId}
          preferProblem={preferProblem}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function CustomerMailDraftModal({
  projectId,
  preferProblem,
  onClose,
}: {
  projectId: string;
  preferProblem: boolean;
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [prepared, setPrepared] = useState<PreparedCustomerMail | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const [eventNote, setEventNote] = useState<CustomerMailEvent>(
    statusOnGenerate(),
  );
  const [actionsArmed, setActionsArmed] = useState(false);
  const [attachmentNote, setAttachmentNote] = useState(false);

  function applyPrepared(row: PreparedCustomerMail) {
    setPrepared(row);
    const nextSubject = row.mailSubject || row.draft?.subject || "";
    const nextBody = row.mailBody || row.draft?.body || "";
    setSubject(nextSubject);
    setBody(nextBody);
    setEventNote(row.event || statusOnGenerate());
    setCopyNote(null);
    setActionsArmed(false);
    setAttachmentNote(false);
  }

  function load(milestone?: CustomerMailMilestone) {
    startTransition(async () => {
      setError(null);
      const form = new FormData();
      form.set("projectId", projectId);
      if (milestone) form.set("milestone", milestone);
      if (preferProblem) form.set("preferProblem", "1");
      const result = await prepareCustomerMailAction(null, form);
      if (!result.ok || !result.data) {
        setError(result.ok ? "Bozza non disponibile." : result.message);
        return;
      }
      applyPrepared(result.data);
    });
  }

  useEffect(() => {
    let cancelled = false;
    startTransition(async () => {
      setError(null);
      const form = new FormData();
      form.set("projectId", projectId);
      if (preferProblem) form.set("preferProblem", "1");
      const result = await prepareCustomerMailAction(null, form);
      if (cancelled) return;
      if (!result.ok || !result.data) {
        setError(result.ok ? "Bozza non disponibile." : result.message);
        return;
      }
      applyPrepared(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [projectId, preferProblem]);

  useEffect(() => {
    if (!prepared?.draft) {
      setActionsArmed(false);
      return;
    }
    const timer = window.setTimeout(() => setActionsArmed(true), 400);
    return () => window.clearTimeout(timer);
  }, [prepared]);

  async function copyPart(part: "subject" | "body" | "all") {
    if (!actionsArmed) return;
    if (!prepared?.selected || !prepared.draft) return;
    const text =
      part === "subject"
        ? formatCopySubject(subject)
        : part === "body"
          ? formatCopyBody(body)
          : formatCopyAll(subject, body);
    const ok = await writeClipboard(text);
    if (!ok) {
      setCopyNote("Copy failed. Select the text and copy it manually.");
      return;
    }
    setEventNote((current) => statusOnCopy(current));
    setCopyNote(
      part === "all"
        ? "Subject and text copied. No email was sent."
        : part === "subject"
          ? "Subject copied. No email was sent."
          : "Text copied. No email was sent.",
    );
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("milestone", prepared.selected);
    form.set("part", part);
    await copyCustomerMailAction(null, form);
  }

  async function markSent() {
    if (!actionsArmed) return;
    if (!prepared?.selected) return;
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("milestone", prepared.selected);
    const result = await markCustomerMailSentAction(null, form);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setEventNote(statusOnMarkSent());
    setCopyNote(result.message);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-3 sm:items-center"
      role="dialog"
      aria-label="Predisponi mail cliente"
      data-testid="customer-mail-modal"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-300 bg-white p-4 text-slate-900 shadow-2xl">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Bozza controllabile
            </p>
            <h3 className="text-lg font-bold text-slate-900">Predisponi mail cliente</h3>
            <p className="text-xs text-slate-600">
              Il sistema non invia email. Copia il testo e incollalo nel tuo client.
            </p>
          </div>
          <button
            type="button"
            className="rounded-md px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-100"
            onClick={onClose}
            data-testid="customer-mail-close"
          >
            Chiudi
          </button>
        </div>

        {pending && !prepared ? (
          <p className="text-sm text-slate-600">Generazione bozza…</p>
        ) : null}
        {error ? (
          <p className="mb-2 rounded border border-rose-300 bg-rose-50 px-2 py-1 text-sm text-rose-900">
            {error}
          </p>
        ) : null}

        {prepared ? (
          <div className="space-y-3">
            <fieldset>
              <legend className="mb-1 text-xs font-semibold uppercase text-slate-500">
                Tipo comunicazione
              </legend>
              <div className="flex flex-col gap-1">
                {CUSTOMER_MAIL_MILESTONES.map((milestone) => {
                  const suggested = prepared.suggested === milestone;
                  const coherent = prepared.eligible.includes(milestone);
                  return (
                    <label
                      key={milestone}
                      className={cn(
                        "flex items-start gap-2 rounded-md border px-2 py-1.5 text-sm",
                        prepared.selected === milestone
                          ? "border-sky-600 bg-sky-50"
                          : "border-slate-200",
                      )}
                    >
                      <input
                        type="radio"
                        name="customer-mail-milestone"
                        checked={prepared.selected === milestone}
                        onChange={() => load(milestone)}
                        data-testid={`customer-mail-milestone-${milestone}`}
                      />
                      <span>
                        <span className="font-semibold">
                          {CUSTOMER_MAIL_MILESTONE_LABELS[milestone]}
                        </span>
                        {suggested ? (
                          <span className="ml-2 text-[10px] font-bold uppercase text-sky-800">
                            suggerita
                          </span>
                        ) : null}
                        {!coherent ? (
                          <span className="ml-2 text-[10px] font-semibold uppercase text-amber-800">
                            non coerente con lo stato
                          </span>
                        ) : null}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            {!prepared.draft ? (
              <p
                className="rounded-md border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-800"
                data-testid="customer-mail-empty"
              >
                {prepared.emptyMessage ?? NO_ELIGIBLE_CUSTOMER_MAIL_MESSAGE} Puoi
                comunque scegliere un modello: lo stato della commessa non viene
                modificato.
              </p>
            ) : null}
            {prepared.draft ? (
              <>

            {prepared.selected === "COMPLETION" ? (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={attachmentNote}
                  data-testid="customer-mail-attachments"
                  onChange={(event) => {
                    const enabled = event.target.checked;
                    setAttachmentNote(enabled);
                    setBody((current) =>
                      applyCompletionAttachmentSentence(current, enabled),
                    );
                  }}
                />
                <span>
                  Indica che saranno allegati documenti
                  <span className="mt-1 block text-xs font-normal text-slate-600">
                    {attachmentNote
                      ? COMPLETION_ATTACHMENT_SENTENCE
                      : "Disattivo: la bozza non afferma che i documenti siano allegati."}
                  </span>
                </span>
              </label>
            ) : null}

            <p className="text-sm">
              <span className="font-semibold">Destinatario: </span>
              {prepared.draft.recipientAvailable
                ? prepared.draft.recipientEmail
                : "Email destinatario non disponibile"}
            </p>

            {prepared.draft.warnings.length > 0 ? (
              <div
                className="rounded-md border-2 border-amber-500 bg-amber-50 px-3 py-2 text-xs text-amber-950"
                data-testid="customer-mail-warnings"
              >
                <p className="mb-1 font-bold uppercase tracking-wide">
                  {PLANNER_WARNING_HEADING}
                </p>
                <p className="mb-1 text-[10px] font-semibold uppercase text-amber-800">
                  Solo Planner — non fa parte della mail cliente
                </p>
                <ul>
                  {prepared.draft.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <label className="block text-sm font-semibold">
              Oggetto
              <input
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm font-normal text-slate-900"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                data-testid="customer-mail-subject"
              />
            </label>
            <label className="block text-sm font-semibold">
              Corpo
              <textarea
                className="mt-1 min-h-48 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm font-normal text-slate-900"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                data-testid="customer-mail-body"
              />
            </label>

            <p
              className="text-xs font-semibold text-slate-600"
              data-testid="customer-mail-status"
              data-status={eventNote}
            >
              {statusLabel(eventNote)}
            </p>
            {copyNote ? (
              <p className="text-xs text-slate-700">{copyNote}</p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold disabled:opacity-50"
                onClick={() => void copyPart("subject")}
                disabled={!actionsArmed}
                data-testid="customer-mail-copy-subject"
              >
                <Copy className="size-3.5" aria-hidden />
                COPIA OGGETTO
              </button>
              <button
                type="button"
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold disabled:opacity-50"
                onClick={() => void copyPart("body")}
                disabled={!actionsArmed}
                data-testid="customer-mail-copy-body"
              >
                COPIA TESTO
              </button>
              <button
                type="button"
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-slate-800 bg-slate-800 px-3 text-xs font-bold text-white disabled:opacity-50"
                onClick={() => void copyPart("all")}
                disabled={!actionsArmed}
                data-testid="customer-mail-copy-all"
              >
                COPIA TUTTO
              </button>
              <button
                type="button"
                className="inline-flex min-h-9 items-center rounded-md border border-slate-300 px-3 text-xs font-semibold disabled:opacity-50"
                onClick={() => void markSent()}
                disabled={!actionsArmed}
                data-testid="customer-mail-mark-sent"
              >
                SEGNA COME INVIATA
              </button>
            </div>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
