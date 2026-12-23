"use client";

/**
 * Scheda tecnica semplificata v4.1 — solo campi operativi utili.
 */
import { useState } from "react";
import { updateTechnicalDataAction } from "@/app/actions/projects";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Card,
  CardBody,
  CardHeader,
  Field,
  FormSection,
  Select,
  TextArea,
  TextInput,
} from "@/components/ui";
import { INSTALLATION_TYPES, SITE_TYPES, WORK_AREAS } from "@/lib/domain/enums";
import {
  INSTALLATION_TYPE_LABELS,
  SITE_TYPE_LABELS,
  WORK_AREA_LABELS,
} from "@/lib/domain/labels";
import {
  ACTIVITY_OPTIONS,
  TECHNICAL_DEFINITION_OPTIONS,
} from "@/lib/domain/scheda-operativa";
import type { ProductChoice } from "@/lib/services/planned-products";

export type TechnicalValues = {
  installationType: string | null;
  workArea: string | null;
  siteType: string | null;
  technicalDefinitionType: string | null;
  activitiesRequested: string[];
  activitiesOtherText: string | null;
  technicalNotes: string | null;
};

function ProductList({ products }: { products: ProductChoice[] }) {
  const chosen = products.filter((product) => product.quantity != null);
  if (products.length === 0) {
    return (
      <p className="text-sm text-slate-600">
        No product types have been configured. You can still save the technical
        sheet. An administrator adds product types in Customisation.
      </p>
    );
  }
  if (chosen.length === 0) {
    return <p className="text-sm text-slate-600">No products selected.</p>;
  }
  return (
    <ul className="space-y-1 text-sm text-slate-700">
      {chosen.map((product) => (
        <li key={product.code}>
          {product.label}: {product.quantity}
          {product.inactive ? " (inactive)" : ""}
        </li>
      ))}
    </ul>
  );
}

export function TechnicalPanel({
  projectId,
  values,
  canEdit,
  version,
  products,
}: {
  projectId: string;
  values: TechnicalValues;
  canEdit: boolean;
  version: number;
  products: ProductChoice[];
  /** @deprecated retained for page compat */
  lines?: unknown[];
}) {
  const [activities, setActivities] = useState(values.activitiesRequested);
  const [otherText, setOtherText] = useState(values.activitiesOtherText ?? "");
  const [quantities, setQuantities] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const product of products) {
      if (product.quantity != null) initial[product.code] = String(product.quantity);
    }
    return initial;
  });

  if (!canEdit) {
    return (
      <Card>
        <CardHeader title="Technical sheet" description="Read only." />
        <CardBody className="space-y-3 text-sm text-slate-700">
          <p>Installation type: {values.installationType ?? "—"}</p>
          <p>Work area: {values.workArea ?? "—"}</p>
          <p>Site type: {values.siteType ?? "—"}</p>
          <div>
            <p className="font-semibold text-slate-900">Products to Install</p>
            <ProductList products={products} />
          </div>
        </CardBody>
      </Card>
    );
  }

  return (
    <ActionForm action={updateTechnicalDataAction} className="space-y-4">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="version" value={version} />
      {/* Campi legacy non più mostrati: inviati vuoti/false per non rompere lo schema */}
      <input type="hidden" name="dismantlingRequired" value="" />
      <input type="hidden" name="electricalConnections" value="" />
      <input type="hidden" name="wiringInterlocks" value="" />
      <input type="hidden" name="testingRequired" value="" />
      <input type="hidden" name="workAtHeight" value="" />
      <input type="hidden" name="specialEnvironment" value="" />
      <input type="hidden" name="nightWork" value="" />
      <input type="hidden" name="weekendWork" value="" />

      <Card>
        <CardHeader
          title="Technical sheet"
          description="Essential technical data. The crew-day estimate is managed in Planning."
        />
        <CardBody className="space-y-6">
          <FormSection title="Classification" columns={2}>
            <Field label="Installation type" htmlFor="installationType">
              <Select
                id="installationType"
                name="installationType"
                defaultValue={values.installationType ?? ""}
              >
                <option value="">To be defined</option>
                {INSTALLATION_TYPES.map((code) => (
                  <option key={code} value={code}>
                    {INSTALLATION_TYPE_LABELS[code]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Work area" htmlFor="workArea">
              <Select id="workArea" name="workArea" defaultValue={values.workArea ?? ""}>
                <option value="">To be defined</option>
                {WORK_AREAS.map((code) => (
                  <option key={code} value={code}>
                    {WORK_AREA_LABELS[code]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Site type" htmlFor="siteType">
              <Select id="siteType" name="siteType" defaultValue={values.siteType ?? ""}>
                <option value="">To be defined</option>
                {SITE_TYPES.map((code) => (
                  <option key={code} value={code}>
                    {SITE_TYPE_LABELS[code]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Technical definition type" htmlFor="technicalDefinitionType">
              <Select
                id="technicalDefinitionType"
                name="technicalDefinitionType"
                defaultValue={values.technicalDefinitionType ?? ""}
              >
                <option value="">To be defined</option>
                {TECHNICAL_DEFINITION_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </Field>
          </FormSection>

          <FormSection title="Requested activities" columns={1}>
            <div className="space-y-2">
              {ACTIVITY_OPTIONS.map((opt) => {
                const checked = activities.includes(opt.code);
                return (
                  <label key={opt.code} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setActivities((prev) =>
                          checked
                            ? prev.filter((c) => c !== opt.code)
                            : [...prev, opt.code],
                        );
                      }}
                    />
                    {opt.label}
                  </label>
                );
              })}
              {activities.map((code) => (
                <input key={code} type="hidden" name="activities" value={code} />
              ))}
            </div>
            {activities.includes("ALTRO") ? (
              <Field label="Other (describe)" htmlFor="activitiesOtherText" required>
                <TextInput
                  id="activitiesOtherText"
                  name="activitiesOtherText"
                  value={otherText}
                  onChange={(e) => setOtherText(e.target.value)}
                  required
                  maxLength={150}
                />
              </Field>
            ) : (
              <input type="hidden" name="activitiesOtherText" value="" />
            )}
          </FormSection>

          <FormSection title="Products to Install" columns={1}>
            {products.length === 0 ? (
              <p className="text-sm text-slate-600">
                No product types have been configured. You can still save the technical
                sheet. An administrator adds product types in Customisation.
              </p>
            ) : (
              <div className="space-y-2">
                {products.map((product) => {
                  const selected = quantities[product.code] != null;
                  return (
                    <div key={product.code} className="flex flex-wrap items-center gap-3">
                      <input type="hidden" name="offeredProduct" value={product.code} />
                      <label className="flex min-h-11 items-center gap-2 text-sm" htmlFor={`product_${product.code}`}>
                        <input
                          id={`product_${product.code}`}
                          type="checkbox"
                          checked={selected}
                          onChange={() => {
                            setQuantities((current) => {
                              const next = { ...current };
                              if (next[product.code] != null) delete next[product.code];
                              else next[product.code] = "1";
                              return next;
                            });
                          }}
                        />
                        <span>
                          {product.label}
                          {product.inactive ? " (inactive)" : ""}
                        </span>
                      </label>
                      {selected ? (
                        <>
                          <input type="hidden" name="productCode" value={product.code} />
                          <label className="flex items-center gap-2 text-sm" htmlFor={`quantity_${product.code}`}>
                            Quantity
                            <input
                              id={`quantity_${product.code}`}
                              name={`quantity_${product.code}`}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={10000}
                              step={1}
                              required
                              value={quantities[product.code]}
                              onChange={(event) => {
                                const value = event.target.value;
                                setQuantities((current) => ({ ...current, [product.code]: value }));
                              }}
                              className="w-28 rounded-lg border border-slate-300 px-3 py-2"
                            />
                          </label>
                        </>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </FormSection>

          <Field label="Technical notes" htmlFor="technicalNotes">
            <TextArea
              id="technicalNotes"
              name="technicalNotes"
              defaultValue={values.technicalNotes ?? ""}
              rows={2}
              maxLength={400}
            />
          </Field>

          <SubmitButton size="grande">Save technical sheet</SubmitButton>
        </CardBody>
      </Card>
    </ActionForm>
  );
}
