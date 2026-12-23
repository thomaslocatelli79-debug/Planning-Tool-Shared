"use client";

import { useMemo, useState } from "react";
import { Field, Select, TextInput } from "@/components/ui";
import type {
  InstallationContractorChoice,
  InstallationProductChoice,
} from "@/lib/domain/installation-quantity";
import { remainingQuantity } from "@/lib/domain/installation-overview";
import { toDateInputValue } from "@/lib/utils/dates";

function plannedValue(product: InstallationProductChoice): string {
  return product.plannedQuantity == null ? "" : String(product.plannedQuantity);
}

function proposedReturnQuantity(product: InstallationProductChoice): string | undefined {
  if (product.previouslyInstalled == null || product.plannedQuantity == null) return undefined;
  const remaining = remainingQuantity(product.plannedQuantity, product.previouslyInstalled);
  if (remaining == null || remaining <= 0) return undefined;
  return String(remaining);
}

export function InstalledProductsFields({
  products,
  extraProducts,
  contractors,
  defaultDate,
  hiddenWhenNotPerformed = false,
  outcome,
  recordedProductCodes = [],
  mode = "completion",
  defaultContractorId,
}: {
  products: InstallationProductChoice[];
  extraProducts: Array<{ code: string; label: string }>;
  contractors: InstallationContractorChoice[];
  defaultDate: string;
  hiddenWhenNotPerformed?: boolean;
  outcome?: string;
  recordedProductCodes?: string[];
  mode?: "completion" | "returnVisit";
  defaultContractorId?: string | null;
}) {
  const submissionKey = useMemo(() => crypto.randomUUID(), []);
  const [extraCode, setExtraCode] = useState("");
  const [override, setOverride] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const preferredContractor =
    defaultContractorId && contractors.some((contractor) => contractor.id === defaultContractorId)
      ? defaultContractorId
      : contractors.length === 1
        ? (contractors[0]?.id ?? "")
        : "";
  const [batchContractor, setBatchContractor] = useState(preferredContractor);
  const recorded = useMemo(() => new Set(recordedProductCodes), [recordedProductCodes]);
  const multipleContractors = contractors.length > 1;
  const defaultContractor = preferredContractor;
  const today = toDateInputValue(new Date());
  const installationDate = defaultDate > today ? today : defaultDate;
  const returnVisit = mode === "returnVisit";
  const completedAsPlanned = !returnVisit && outcome === "COMPLETATA_REGOLARMENTE";
  const plannedProducts = products.filter(
    (product) => product.plannedQuantity != null && !recorded.has(product.code),
  );
  const alreadyRecorded = products.filter((product) => recorded.has(product.code));
  const proposedTotal = plannedProducts.reduce(
    (sum, product) => sum + (product.plannedQuantity ?? 0),
    0,
  );
  const compact = completedAsPlanned && plannedProducts.length > 0 && !override;
  const submitQuantities = completedAsPlanned ? confirmed : true;
  const selectedContractor = multipleContractors ? batchContractor : defaultContractor;
  const contractorName =
    contractors.find((contractor) => contractor.id === selectedContractor)?.name ??
    contractors[0]?.name ??
    "";
  const visibleProducts = returnVisit
    ? products
    : products.filter((product) => !recorded.has(product.code));

  if (hiddenWhenNotPerformed && outcome === "NON_ESEGUITA") {
    return (
      <p className="text-sm text-slate-600">
        A not-performed outcome does not record installed quantities.
      </p>
    );
  }

  return (
    <div
      className="space-y-3 rounded-lg border-2 border-brand-200 bg-slate-50 p-4"
      data-testid="installed-products"
    >
      <input type="hidden" name="submissionKey" value={submissionKey} />
      <div>
        <p className="text-base font-semibold text-slate-900">Installed Products</p>
        <p className="text-sm text-slate-700">
          {returnVisit
            ? "Record only the additional units installed on this visit. Proposed remaining quantities stay editable and are recorded only after you confirm them."
            : completedAsPlanned
              ? "These planned quantities will be recorded only after you confirm them."
              : "Optional. Leave a quantity blank if it was not recorded. Enter 0 only for an explicit zero. Planned quantities are shown for reference and are not copied."}
        </p>
      </div>
      {!returnVisit && alreadyRecorded.length > 0 ? (
        <p className="text-sm text-slate-600">
          Already recorded: {alreadyRecorded.map((product) => product.label).join(", ")}. Those
          quantities will not be recorded again.
        </p>
      ) : null}
      {products.length === 0 && extraProducts.length === 0 ? (
        <p className="text-sm text-slate-600">No installed quantities entered.</p>
      ) : null}
      {completedAsPlanned && plannedProducts.length === 0 && products.length === 0 ? (
        <p className="text-sm text-slate-600">No planned products are available to copy.</p>
      ) : null}
      {compact ? (
        <div className="space-y-3" data-testid="planned-quantity-confirmation">
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {plannedProducts.map((product) => (
              <li
                key={product.code}
                className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
              >
                <span className="font-medium text-slate-900">{product.label}</span>
                <span className="text-base font-bold text-slate-900">{product.plannedQuantity}</span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 bg-slate-50 px-3 py-2 text-sm">
              <span className="font-semibold text-slate-900">Total proposed units</span>
              <span className="text-base font-bold text-slate-900">{proposedTotal}</span>
            </li>
          </ul>
          {multipleContractors ? (
            <Field label="Installation contractor" htmlFor="installedBatchSupplier" required>
              <Select
                id="installedBatchSupplier"
                value={batchContractor}
                onChange={(event) => setBatchContractor(event.target.value)}
                required={confirmed}
              >
                <option value="">Choose contractor</option>
                {contractors.map((contractor) => (
                  <option key={contractor.id} value={contractor.id}>
                    {contractor.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <p className="text-sm text-slate-800">
              Installation contractor: <span className="font-semibold">{contractorName}</span>
            </p>
          )}
          {confirmed
            ? plannedProducts.map((product) => (
                <span key={product.code}>
                  <input type="hidden" name="installedProductCode" value={product.code} />
                  <input type="hidden" name="installedQuantity" value={plannedValue(product)} />
                  <input type="hidden" name="installedSupplierId" value={selectedContractor} />
                </span>
              ))
            : null}
          <button
            type="button"
            className="text-sm font-semibold text-brand-700 underline-offset-2 hover:underline"
            onClick={() => setOverride(true)}
          >
            Change quantities
          </button>
        </div>
      ) : (
        <>
          {visibleProducts.map((product) => {
            const remaining =
              product.plannedQuantity == null
                ? null
                : remainingQuantity(product.plannedQuantity, product.previouslyInstalled ?? null);
            const unknownRemainder =
              returnVisit && (product.previouslyInstalled == null || product.plannedQuantity == null);
            return (
              <div
                key={product.code}
                className={`grid gap-2 ${returnVisit ? "grid-cols-1" : "sm:grid-cols-4"}`}
              >
                {submitQuantities ? (
                  <input type="hidden" name="installedProductCode" value={product.code} />
                ) : null}
                <div>
                  <p className="text-xs text-slate-500">Product</p>
                  <p className="font-medium">{product.label}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Planned quantity</p>
                  <p>{product.plannedQuantity ?? "—"}</p>
                </div>
                {returnVisit ? (
                  <>
                    <div>
                      <p className="text-xs text-slate-500">Previously installed</p>
                      <p>
                        {product.previouslyInstalled == null
                          ? "Not recorded"
                          : product.previouslyInstalled}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Remaining</p>
                      <p>{remaining == null ? "Not recorded" : remaining}</p>
                      {unknownRemainder ? (
                        <p className="text-xs text-amber-800">
                          A reliable remainder cannot be determined.
                        </p>
                      ) : null}
                    </div>
                  </>
                ) : null}
                <Field
                  label={returnVisit ? "Additional installed quantity" : "Actual installed quantity"}
                  htmlFor={`installed-${product.code}`}
                >
                  <TextInput
                    id={`installed-${product.code}`}
                    name={submitQuantities ? "installedQuantity" : undefined}
                    type="number"
                    min={0}
                    max={10000}
                    step={1}
                    inputMode="numeric"
                    defaultValue={
                      returnVisit
                        ? proposedReturnQuantity(product)
                        : completedAsPlanned && product.plannedQuantity != null
                          ? String(product.plannedQuantity)
                          : undefined
                    }
                  />
                </Field>
              <div className={returnVisit ? "min-w-0" : undefined}>
                <Field
                  label="Installation contractor"
                  htmlFor={`installed-supplier-${product.code}`}
                  required={multipleContractors}
                >
                  <Select
                    id={`installed-supplier-${product.code}`}
                    name={submitQuantities ? "installedSupplierId" : undefined}
                    defaultValue={defaultContractor}
                    required={multipleContractors && submitQuantities}
                    className="w-full max-w-full"
                  >
                    {multipleContractors ? <option value="">Choose contractor</option> : null}
                    {contractors.map((contractor) => (
                      <option key={contractor.id} value={contractor.id}>
                        {contractor.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              </div>
            );
          })}
          {extraProducts.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-4">
              <Field label="Additional product" htmlFor="installedExtraProductCode">
                <Select
                  id="installedExtraProductCode"
                  name={submitQuantities ? "installedExtraProductCode" : undefined}
                  value={extraCode}
                  onChange={(event) => setExtraCode(event.target.value)}
                >
                  <option value="">None</option>
                  {extraProducts.map((product) => (
                    <option key={product.code} value={product.code}>
                      {product.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <div>
                <p className="text-xs text-slate-500">Planned quantity</p>
                <p>—</p>
              </div>
              <Field
                label={returnVisit ? "Additional installed quantity" : "Actual installed quantity"}
                htmlFor="installedExtraQuantity"
              >
                <TextInput
                  id="installedExtraQuantity"
                  name={submitQuantities ? "installedExtraQuantity" : undefined}
                  type="number"
                  min={0}
                  max={10000}
                  step={1}
                />
              </Field>
              <Field
                label="Installation contractor"
                htmlFor="installedExtraSupplierId"
                required={multipleContractors && extraCode !== ""}
                className="sm:col-span-4"
              >
                <Select
                  id="installedExtraSupplierId"
                  name={submitQuantities ? "installedExtraSupplierId" : undefined}
                  defaultValue={defaultContractor}
                  className="w-full max-w-full"
                >
                  {multipleContractors ? <option value="">Choose contractor</option> : null}
                  {contractors.map((contractor) => (
                    <option key={contractor.id} value={contractor.id}>
                      {contractor.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          ) : null}
        </>
      )}
      {completedAsPlanned && plannedProducts.length > 0 && multipleContractors && !compact ? (
        <p className="text-sm text-slate-600">
          Choose the installation contractor before recording these quantities.
        </p>
      ) : null}
      <Field label="Actual installation date" htmlFor="installedOccurredAt">
        <TextInput
          id="installedOccurredAt"
          name="installedOccurredAt"
          type="date"
          max={today}
          defaultValue={installationDate}
        />
      </Field>
      <div
        className="rounded-lg border-2 border-brand-600 bg-white p-3"
        data-testid="installed-quantity-confirm"
      >
        <label className="flex items-start gap-3 text-sm font-semibold text-slate-900">
          <input
            type="checkbox"
            name="installedConfirmed"
            value="1"
            className="mt-1 size-4"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          <span>
            {completedAsPlanned && plannedProducts.length > 0
              ? "Confirm installed quantities"
              : "I confirm these quantities are work already carried out."}
          </span>
        </label>
        {completedAsPlanned && plannedProducts.length > 0 ? (
          <p className="mt-2 text-sm text-slate-700">
            One confirmation covers every proposed product on this project.
          </p>
        ) : null}
      </div>
      {completedAsPlanned && plannedProducts.length > 0 && !confirmed ? (
        <p
          className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-950"
          data-testid="quantities-will-not-be-recorded"
        >
          Installed quantities will not be recorded for this project.
        </p>
      ) : null}
    </div>
  );
}
