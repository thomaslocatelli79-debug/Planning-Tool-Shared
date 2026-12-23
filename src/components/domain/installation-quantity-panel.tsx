"use client";

import { useMemo } from "react";
import {
  correctInstallationQuantityAction,
  reverseInstallationQuantityAction,
} from "@/app/actions/installation-quantity";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Card, CardBody, CardHeader, Field, TextInput } from "@/components/ui";
import { toDateInputValue } from "@/lib/utils/dates";

export type InstallationQuantityView = {
  id: string;
  productLabel: string;
  productCode: string;
  quantity: number;
  occurredAt: Date | string;
  source: string;
  supplierName: string;
  recordedByName: string | null;
  deletedAt: Date | string | null;
  note: string | null;
};

function CorrectionForm({ row }: { row: InstallationQuantityView }) {
  const submissionKey = useMemo(() => crypto.randomUUID(), []);
  return (
    <div className="mt-2 grid gap-2 sm:grid-cols-2">
      <ActionForm action={correctInstallationQuantityAction} className="space-y-2">
        <input type="hidden" name="id" value={row.id} />
        <input type="hidden" name="submissionKey" value={submissionKey} />
        <Field label="Corrected quantity" htmlFor={`correct-${row.id}`}>
          <TextInput
            id={`correct-${row.id}`}
            name="quantity"
            type="number"
            min={0}
            max={10000}
            defaultValue={row.quantity}
            required
          />
        </Field>
        <Field label="Installation date" htmlFor={`correct-date-${row.id}`}>
          <TextInput
            id={`correct-date-${row.id}`}
            name="occurredAt"
            type="date"
            defaultValue={toDateInputValue(row.occurredAt)}
          />
        </Field>
        <Field label="Correction note" htmlFor={`correct-note-${row.id}`}>
          <TextInput id={`correct-note-${row.id}`} name="note" maxLength={300} />
        </Field>
        <SubmitButton size="piccolo">Correct</SubmitButton>
      </ActionForm>
      <ActionForm action={reverseInstallationQuantityAction} className="space-y-2">
        <input type="hidden" name="id" value={row.id} />
        <Field label="Cancellation note" htmlFor={`reverse-note-${row.id}`}>
          <TextInput id={`reverse-note-${row.id}`} name="note" maxLength={300} />
        </Field>
        <SubmitButton
          size="piccolo"
          variant="pericolo"
          confirmMessage="This will remove the recorded quantity from installation totals and reports. The original recording will remain available in History."
        >
          Cancel recording
        </SubmitButton>
      </ActionForm>
    </div>
  );
}

export function InstallationQuantityPanel({
  rows,
  canCorrect,
}: {
  rows: InstallationQuantityView[];
  canCorrect: boolean;
}) {
  const active = rows.filter((row) => row.deletedAt == null);
  const history = rows.filter((row) => row.deletedAt != null);

  return (
    <div data-testid="installation-quantity-panel" id="installation-quantity-panel">
      <Card>
        <CardHeader
          title="Installed quantities"
          description="Each recording keeps its contractor and installation event. Corrections keep the previous row."
        />
        <CardBody className="space-y-3">
          {active.length === 0 ? (
            <p className="text-sm text-slate-600">No installed quantities recorded.</p>
          ) : (
            <ul className="space-y-3">
              {active.map((row) => (
                <li key={row.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <p className="font-semibold">
                    {row.productLabel}: {row.quantity}
                  </p>
                  <p className="text-slate-600">
                    {row.supplierName} · {toDateInputValue(row.occurredAt)} ·{" "}
                    {row.source === "RETURN_VISIT" ? "Return visit" : "Completion"}
                    {row.recordedByName ? ` · ${row.recordedByName}` : ""}
                  </p>
                  {canCorrect ? <CorrectionForm row={row} /> : null}
                </li>
              ))}
            </ul>
          )}
          <div id="installation-quantity-history">
            <p className="text-sm font-semibold text-slate-800">History</p>
            {history.length === 0 ? (
              <p className="mt-1 text-sm text-slate-600">No cancelled or corrected recordings.</p>
            ) : (
              <ul className="mt-1 space-y-1 text-sm text-slate-600">
                {history.map((row) => (
                  <li key={row.id}>
                    {row.productLabel}: {row.quantity} · {row.supplierName} ·{" "}
                    {row.source === "RETURN_VISIT" ? "Return visit" : "Completion"} · cancelled or
                    superseded
                    {row.note ? ` · ${row.note}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
