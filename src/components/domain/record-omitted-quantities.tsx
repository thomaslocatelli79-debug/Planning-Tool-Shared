"use client";

import { useState } from "react";
import { recordOmittedInstallationQuantitiesAction } from "@/app/actions/installation-quantity";
import { InstalledProductsFields } from "@/components/domain/installed-products-fields";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Card, CardBody, CardHeader } from "@/components/ui";
import type {
  InstallationContractorChoice,
  InstallationProductChoice,
} from "@/lib/domain/installation-quantity";
import { installationDiscrepancies } from "@/lib/domain/installation-discrepancy";
import { toDateInputValue } from "@/lib/utils/dates";

function submittedLines(form: HTMLFormElement) {
  const codes = [...form.querySelectorAll<HTMLInputElement>('input[name="installedProductCode"]')].map(
    (input) => input.value,
  );
  const quantities = [...form.querySelectorAll<HTMLInputElement>('input[name="installedQuantity"]')].map(
    (input) => input.value.trim(),
  );
  const extraCode = form.querySelector<HTMLSelectElement>('select[name="installedExtraProductCode"]')?.value;
  const extraQuantity = form.querySelector<HTMLInputElement>('input[name="installedExtraQuantity"]')?.value.trim();
  const lines: Array<{ productCode: string; quantity: number }> = [];
  for (let index = 0; index < Math.max(codes.length, quantities.length); index += 1) {
    const raw = quantities[index] ?? "";
    if (raw === "" || !/^\d+$/.test(raw)) continue;
    const productCode = codes[index] ?? "";
    if (!productCode) continue;
    lines.push({ productCode, quantity: Number(raw) });
  }
  if (extraCode && extraQuantity && /^\d+$/.test(extraQuantity)) {
    lines.push({ productCode: extraCode, quantity: Number(extraQuantity) });
  }
  return lines;
}

export function RecordOmittedQuantities({
  projectId,
  products,
  extraProducts,
  contractors,
  recordedProductCodes,
  notPerformed,
}: {
  projectId: string;
  products: InstallationProductChoice[];
  extraProducts: Array<{ code: string; label: string }>;
  contractors: InstallationContractorChoice[];
  recordedProductCodes: string[];
  notPerformed: boolean;
}) {
  const [mismatch, setMismatch] = useState<ReturnType<typeof installationDiscrepancies>>([]);
  const [confirmed, setConfirmed] = useState(false);

  if (notPerformed) {
    return (
      <div id="record-installed-quantities" data-testid="record-installed-quantities">
        <Card>
          <CardHeader title="Record installed quantities" />
          <CardBody>
            <p className="text-sm text-slate-600">
              A not-performed outcome cannot record a positive installed quantity.
            </p>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div id="record-installed-quantities" data-testid="record-installed-quantities">
      <Card>
        <CardHeader
          title="Record installed quantities"
          description="Record previously omitted or cancelled quantities. This does not change the project status."
        />
        <CardBody>
          <ActionForm
            action={recordOmittedInstallationQuantitiesAction}
            onSubmit={(event) => {
              const form = event.currentTarget;
              const lines = submittedLines(form);
              const discrepancies = installationDiscrepancies(
                products.map((product) => ({
                  code: product.code,
                  label: product.label,
                  quantity: product.plannedQuantity,
                })),
                lines,
              );
              const flag = form.querySelector<HTMLInputElement>('input[name="quantityDiscrepancyConfirmed"]');
              if (discrepancies.length > 0 && flag?.value !== "1") {
                event.preventDefault();
                setMismatch(discrepancies);
                setConfirmed(false);
              }
            }}
          >
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="quantityDiscrepancyConfirmed" value={confirmed ? "1" : ""} />
            <InstalledProductsFields
              products={products}
              extraProducts={extraProducts}
              contractors={contractors}
              defaultDate={toDateInputValue(new Date())}
              recordedProductCodes={recordedProductCodes}
            />
            {mismatch.length > 0 ? (
              <div
                className="rounded-lg border-2 border-amber-400 bg-amber-50 p-3 text-sm text-amber-950"
                data-testid="quantity-mismatch-dialog"
              >
                <p className="font-semibold">Installation quantity mismatch</p>
                {mismatch.map((row) => (
                  <div key={row.code} className="mt-2">
                    <p>Product: {row.label}</p>
                    <p>Planned: {row.planned ?? "—"}</p>
                    <p>Installed: {row.installed}</p>
                    <p>Remaining: {row.remaining ?? "—"}</p>
                  </div>
                ))}
                <p className="mt-2">The recorded quantities differ from the planned quantities.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                    onClick={() => setMismatch([])}
                  >
                    Review quantities
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-brand-700 px-3 py-2 text-sm font-semibold text-white"
                    onClick={(event) => {
                      const form = event.currentTarget.form;
                      const flag = form?.querySelector<HTMLInputElement>(
                        'input[name="quantityDiscrepancyConfirmed"]',
                      );
                      if (flag) flag.value = "1";
                      setConfirmed(true);
                      setMismatch([]);
                      form?.requestSubmit();
                    }}
                  >
                    Confirm recording
                  </button>
                </div>
              </div>
            ) : null}
            <SubmitButton>Record installed quantities</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}
