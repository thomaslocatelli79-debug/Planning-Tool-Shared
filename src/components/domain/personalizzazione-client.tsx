"use client";

import { useState, useTransition } from "react";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  applySupplierImportAction,
  deactivateConfigOptionAction,
  previewSupplierImportAction,
  saveConfigOptionAction,
} from "@/app/actions/personalizzazione";

type Option = {
  id: string;
  category: string;
  code: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
  requiresText: boolean;
};

type CatalogMeta = { category: string; label: string };

function CatalogueOptions({
  category,
  options,
  emptyText,
}: {
  category: string;
  options: Option[];
  emptyText?: string;
}) {
  const visible = options.filter((option) => option.category === category);
  return (
    <>
      {visible.length === 0 && emptyText ? (
        <p className="mt-3 text-sm text-slate-600">{emptyText}</p>
      ) : null}
      <ul className="mt-4 divide-y divide-slate-100">
        {visible.map((option) => (
          <li
            key={option.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
          >
            <div>
              <span className="font-semibold">{option.label}</span>
              <span className="ml-2 text-xs text-slate-500">{option.code}</span>
              {!option.isActive ? (
                <span className="ml-2 text-xs font-semibold text-rose-700">INACTIVE</span>
              ) : null}
            </div>
            {option.isActive ? (
              <ActionForm action={deactivateConfigOptionAction}>
                <input type="hidden" name="id" value={option.id} />
                <SubmitButton variant="secondario" size="piccolo">
                  Deactivate
                </SubmitButton>
              </ActionForm>
            ) : null}
          </li>
        ))}
      </ul>
      <ActionForm action={saveConfigOptionAction} className="mt-4 space-y-2 border-t pt-4">
        <h3 className="font-semibold">Add option</h3>
        <input type="hidden" name="category" value={category} />
        <input type="hidden" name="isActive" value="1" />
        <label className="block text-sm">
          Code
          <input name="code" required className="mt-1 w-full rounded-lg border px-3 py-2" />
        </label>
        <label className="block text-sm">
          Label
          <input name="label" required className="mt-1 w-full rounded-lg border px-3 py-2" />
        </label>
        <label className="block text-sm">
          Order
          <input
            type="number"
            name="sortOrder"
            defaultValue={100}
            className="mt-1 w-full rounded-lg border px-3 py-2"
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="requiresText" value="1" />
          Requires free text
        </label>
        <SubmitButton>Save option</SubmitButton>
      </ActionForm>
    </>
  );
}

export function ProductsToInstallSection({ options }: { options: Option[] }) {
  return (
    <section
      aria-label="Products to Install"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <h2 className="text-lg font-bold">Products to Install</h2>
      <p className="mt-1 text-sm text-slate-600">
        Product types available on each project’s Technical Data. Deactivating a type
        keeps it on projects that already use it.
      </p>
      <CatalogueOptions
        category="PRODUCT_TYPE"
        options={options}
        emptyText="No product types yet. Add one below."
      />
    </section>
  );
}

export function PersonalizzazioneClient({
  catalogs,
  options,
}: {
  catalogs: CatalogMeta[];
  options: Option[];
}) {
  const [category, setCategory] = useState(catalogs[0]?.category ?? "");
  const [preview, setPreview] = useState<{
    suppliersToCreate: string[];
    suppliersToUpdate: string[];
    teamsToCreate: string[];
    errors: string[];
    rowsJson: string;
    rowCount: number;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-lg font-bold">Import installers from Excel</h2>
        <p className="mt-1 text-sm text-slate-600">
          No email: only supplier and crew records are updated.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <a
            href="/api/personalizzazione/template-fornitori"
            className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-3 text-sm font-semibold"
          >
            Download .xlsx template
          </a>
        </div>
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const fd = new FormData(form);
            setMessage(null);
            startTransition(async () => {
              const result = await previewSupplierImportAction(fd);
              if (!result.ok) {
                setPreview(null);
                setMessage(result.message);
                return;
              }
              setPreview({
                suppliersToCreate: result.preview.suppliersToCreate,
                suppliersToUpdate: result.preview.suppliersToUpdate,
                teamsToCreate: result.preview.teamsToCreate,
                errors: result.preview.errors,
                rowsJson: result.rowsJson,
                rowCount: result.preview.rows.length,
              });
            });
          }}
        >
          <input
            type="file"
            name="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            required
            className="block w-full text-sm"
          />
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 rounded-lg bg-[var(--color-navy)] px-4 font-semibold text-white"
          >
            {pending ? "Checking…" : "Validate preview"}
          </button>
        </form>
        {message ? (
          <p className="mt-2 text-sm text-rose-700" role="alert">
            {message}
          </p>
        ) : null}
        {preview ? (
          <div className="mt-4 space-y-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm">
            <p>
              Valid rows: <strong>{preview.rowCount}</strong>
            </p>
            <p>Suppliers to create: {preview.suppliersToCreate.join(", ") || "—"}</p>
            <p>Suppliers to update: {preview.suppliersToUpdate.join(", ") || "—"}</p>
            <p>Crews to create: {preview.teamsToCreate.join(", ") || "—"}</p>
            {preview.errors.length > 0 ? (
              <ul className="list-disc pl-5 text-rose-800">
                {preview.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            ) : null}
            {preview.errors.length === 0 && preview.rowCount > 0 ? (
              <ActionForm action={applySupplierImportAction}>
                <input type="hidden" name="rowsJson" value={preview.rowsJson} />
                <SubmitButton>Update</SubmitButton>
              </ActionForm>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-lg font-bold">Operational catalogues</h2>
        <label className="mt-3 block text-sm">
          Catalogue
          <select
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {catalogs.map((c) => (
              <option key={c.category} value={c.category}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <CatalogueOptions category={category} options={options} />
      </section>
    </div>
  );
}
