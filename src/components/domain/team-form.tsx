"use client";

/**
 * Anagrafica squadra.
 * Se non esistono fornitori, la creazione mostra i campi del nuovo fornitore
 * (niente select vuoto "Scegli...").
 */
import { useState } from "react";
import { saveTeamAction } from "@/app/actions/teams";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  CheckboxField,
  Field,
  FormSection,
  Select,
  TextArea,
  TextInput,
} from "@/components/ui";
import { MACRO_AREAS } from "@/lib/domain/enums";
import { MACRO_AREA_LABELS } from "@/lib/domain/labels";
import {
  PROVINCE_CODES,
  PROVINCES,
  REGIONS,
  macroAreaOfProvince,
} from "@/lib/domain/geo";
import { listLabel } from "@/lib/utils/list";

export type TeamFormValues = {
  id?: string;
  code: string;
  name: string;
  supplierId: string;
  defaultTechnicians: number;
  leadName: string;
  phone: string | null;
  baseCity: string;
  province: string;
  region: string;
  macroArea: string;
  skills: string;
  productTypes: string;
  notes: string | null;
  isActive: boolean;
  deactivationReason: string | null;
};

const NEW_SUPPLIER = "__new__";

export function TeamForm({
  values,
  suppliers,
  mode,
  allowNewSupplier = false,
}: {
  values: TeamFormValues;
  suppliers: Array<{ id: string; name: string }>;
  mode: "creazione" | "modifica";
  allowNewSupplier?: boolean;
}) {
  const [province, setProvince] = useState(values.province);
  const [region, setRegion] = useState(values.region);
  const [macroArea, setMacroArea] = useState(values.macroArea);

  const noSuppliers = suppliers.length === 0;
  const canCreateSupplier = allowNewSupplier || noSuppliers;
  const forceNewSupplier = mode === "creazione" && noSuppliers && canCreateSupplier;

  const initialSupplier = forceNewSupplier
    ? NEW_SUPPLIER
    : values.supplierId ||
      suppliers[0]?.id ||
      (canCreateSupplier ? NEW_SUPPLIER : "");

  const [supplierChoice, setSupplierChoice] = useState(initialSupplier);
  const creatingNewSupplier =
    mode === "creazione" &&
    canCreateSupplier &&
    (forceNewSupplier || supplierChoice === NEW_SUPPLIER);

  function handleProvince(next: string) {
    const code = next.toUpperCase();
    setProvince(code);
    const info = PROVINCES[code];
    if (info) {
      setRegion(info.region);
      const area = macroAreaOfProvince(code);
      if (area) setMacroArea(area);
    }
  }

  return (
    <ActionForm action={saveTeamAction} className="space-y-6">
      {values.id ? <input type="hidden" name="teamId" value={values.id} /> : null}

      <FormSection title="Identification" columns={2}>
        {creatingNewSupplier ? (
          <>
            <input type="hidden" name="supplierId" value={NEW_SUPPLIER} />
            {!forceNewSupplier ? (
              <Field
                label="Supplier"
                htmlFor="supplierChoice"
                className="sm:col-span-2"
              >
                <Select
                  id="supplierChoice"
                  value={supplierChoice}
                  onChange={(event) => setSupplierChoice(event.target.value)}
                >
                  <option value={NEW_SUPPLIER}>+ New supplier</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <p className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                No supplier on record: you are creating the <strong>supplier and the crew</strong> together.
              </p>
            )}
            <Field
              label="Supplier code"
              htmlFor="newSupplierCode"
              required
              hint="e.g. FB001"
            >
              <TextInput
                id="newSupplierCode"
                name="newSupplierCode"
                required
                maxLength={20}
                autoComplete="off"
                placeholder="FB001"
              />
            </Field>
            <Field label="Supplier name" htmlFor="newSupplierName" required>
              <TextInput
                id="newSupplierName"
                name="newSupplierName"
                required
                maxLength={120}
                placeholder="FB impianti"
                defaultValue={values.name || ""}
              />
            </Field>
          </>
        ) : mode === "creazione" && canCreateSupplier ? (
          <Field
            label="Supplier"
            htmlFor="supplierId"
            required
            hint="You can also select + New supplier."
            className="sm:col-span-2"
          >
            <Select
              id="supplierId"
              name="supplierId"
              value={supplierChoice}
              onChange={(event) => setSupplierChoice(event.target.value)}
              required
            >
              <option value={NEW_SUPPLIER}>+ New supplier</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field label="Supplier" htmlFor="supplierId" required>
            <Select
              id="supplierId"
              name="supplierId"
              defaultValue={values.supplierId || suppliers[0]?.id || ""}
              required
            >
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field label="Crew code" htmlFor="code" required hint="Short, e.g. SQ-01">
          <TextInput
            id="code"
            name="code"
            defaultValue={values.code}
            required
            maxLength={20}
          />
        </Field>
        <Field label="Crew name" htmlFor="name" required>
          <TextInput
            id="name"
            name="name"
            defaultValue={values.name}
            required
            maxLength={80}
          />
        </Field>
        <Field label="Crew lead" htmlFor="leadName" required>
          <TextInput
            id="leadName"
            name="leadName"
            defaultValue={values.leadName}
            required
            maxLength={90}
          />
        </Field>
        <Field label="Phone" htmlFor="phone">
          <TextInput
            id="phone"
            name="phone"
            type="tel"
            defaultValue={values.phone ?? ""}
            maxLength={40}
          />
        </Field>
        <Field label="Usual technicians" htmlFor="defaultTechnicians" required>
          <TextInput
            id="defaultTechnicians"
            name="defaultTechnicians"
            type="number"
            min={1}
            defaultValue={values.defaultTechnicians}
            required
          />
        </Field>
      </FormSection>

      <FormSection title="Operating base" columns={3}>
        <Field label="Base city" htmlFor="baseCity" required>
          <TextInput
            id="baseCity"
            name="baseCity"
            defaultValue={values.baseCity}
            required
            maxLength={80}
          />
        </Field>
        <Field label="Province" htmlFor="province" required>
          <Select
            id="province"
            name="province"
            value={province}
            onChange={(event) => handleProvince(event.target.value)}
            required
          >
            <option value="">Choose...</option>
            {PROVINCE_CODES.map((code) => (
              <option key={code} value={code}>
                {code} - {PROVINCES[code]?.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Region" htmlFor="region" required>
          <Select
            id="region"
            name="region"
            value={region}
            onChange={(event) => setRegion(event.target.value)}
            required
          >
            <option value="">Choose...</option>
            {REGIONS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Macro area" htmlFor="macroArea" required>
          <Select
            id="macroArea"
            name="macroArea"
            value={macroArea}
            onChange={(event) => setMacroArea(event.target.value)}
            required
          >
            {MACRO_AREAS.map((area) => (
              <option key={area} value={area}>
                {MACRO_AREA_LABELS[area]}
              </option>
            ))}
          </Select>
        </Field>
      </FormSection>

      <FormSection title="Skills" columns={1}>
        <Field
          label="Skills"
          htmlFor="skills"
          hint="Separated by commas, e.g. electrical, work at height"
        >
          <TextInput
            id="skills"
            name="skills"
            defaultValue={listLabel(values.skills, "")}
            maxLength={300}
          />
        </Field>
        <Field
          label="Product types that can be installed"
          htmlFor="productTypes"
          hint="Separated by commas, e.g. sliding doors, sectional doors"
        >
          <TextInput
            id="productTypes"
            name="productTypes"
            defaultValue={listLabel(values.productTypes, "")}
            maxLength={300}
          />
        </Field>
        <Field label="Operational notes" htmlFor="notes">
          <TextArea
            id="notes"
            name="notes"
            defaultValue={values.notes ?? ""}
            maxLength={150}
            rows={2}
          />
        </Field>
      </FormSection>

      <FormSection title="Status" columns={2}>
        <CheckboxField
          name="isActive"
          label="Crew active"
          hint="Deactivating does not delete the history."
          defaultChecked={values.isActive}
        />
        <Field label="Deactivation reason" htmlFor="deactivationReason">
          <TextInput
            id="deactivationReason"
            name="deactivationReason"
            defaultValue={values.deactivationReason ?? ""}
            maxLength={150}
          />
        </Field>
      </FormSection>

      <SubmitButton size="grande">
        {creatingNewSupplier ? "Create supplier and crew" : mode === "creazione" ? "Create crew" : "Save crew"}
      </SubmitButton>
    </ActionForm>
  );
}
