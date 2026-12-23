"use client";

/**
 * Modulo anagrafica commessa, diviso in sezioni brevi.
 * Scegliendo la provincia vengono compilate automaticamente regione e
 * macro-area: un campo in meno da ricordare.
 */
import { useState } from "react";
import { createProjectAction, updateProjectAction } from "@/app/actions/projects";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  CheckboxField,
  Field,
  FormSection,
  Select,
  TextArea,
  TextInput,
} from "@/components/ui";
import { MACRO_AREAS, PRIORITIES } from "@/lib/domain/enums";
import { MACRO_AREA_LABELS, PRIORITY_LABELS } from "@/lib/domain/labels";
import {
  PROVINCE_CODES,
  PROVINCES,
  REGIONS,
  macroAreaOfProvince,
} from "@/lib/domain/geo";
import { toDateInputValue } from "@/lib/utils/dates";

export type ProjectFormValues = {
  id?: string;
  version?: number;
  code: string;
  title: string;
  customerName: string;
  siteAddress: string;
  zipCode: string | null;
  city: string;
  province: string;
  region: string;
  macroArea: string;
  latitude: number | null;
  longitude: number | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  plannerId: string | null;
  supplierId: string | null;
  priority: string;
  customerTargetDate: Date | null;
  earliestDate: Date | null;
  latestDate: Date | null;
  hasContractConstraint: boolean;
  description: string | null;
  externalLink: string | null;
};

export function ProjectForm({
  mode,
  values,
  suppliers,
  planners,
}: {
  mode: "creazione" | "modifica";
  values: ProjectFormValues;
  suppliers: Array<{ id: string; name: string; isMainInstaller: boolean }>;
  planners: Array<{ id: string; fullName: string }>;
}) {
  const [province, setProvince] = useState(values.province);
  const [region, setRegion] = useState(values.region);
  const [macroArea, setMacroArea] = useState(values.macroArea);
  const [showAdvanced, setShowAdvanced] = useState(false);

  function handleProvinceChange(next: string) {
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
    <ActionForm
      action={mode === "creazione" ? createProjectAction : updateProjectAction}
      className="space-y-6"
    >
      {values.id ? <input type="hidden" name="projectId" value={values.id} /> : null}
      {values.version != null ? (
        <input type="hidden" name="version" value={values.version} />
      ) : null}

      <FormSection
        title="1. Identification"
        description="The minimum details needed to recognise the project."
      >
        <Field
          label="Project code"
          htmlFor="code"
          required
          hint="Unique, e.g. 2026-045"
        >
          <TextInput
            id="code"
            name="code"
            defaultValue={values.code}
            required
            maxLength={30}
            autoFocus={mode === "creazione"}
          />
        </Field>

        <Field label="Short title" htmlFor="title" required>
          <TextInput
            id="title"
            name="title"
            defaultValue={values.title}
            required
            maxLength={120}
            placeholder="e.g. Replacement of 12 doors in the logistics area"
          />
        </Field>

        <Field label="Customer" htmlFor="customerName" required>
          <TextInput
            id="customerName"
            name="customerName"
            defaultValue={values.customerName}
            required
            maxLength={120}
          />
        </Field>

        <Field label="Priority" htmlFor="priority" required>
          <Select id="priority" name="priority" defaultValue={values.priority}>
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABELS[priority]}
              </option>
            ))}
          </Select>
        </Field>
      </FormSection>

      <FormSection title="2. Site" description="Where the installation will be carried out.">
        <Field label="Address" htmlFor="siteAddress" required className="sm:col-span-2">
          <TextInput
            id="siteAddress"
            name="siteAddress"
            defaultValue={values.siteAddress}
            required
            maxLength={180}
          />
        </Field>

        <Field label="Postcode" htmlFor="zipCode">
          <TextInput
            id="zipCode"
            name="zipCode"
            defaultValue={values.zipCode ?? ""}
            maxLength={10}
            inputMode="numeric"
          />
        </Field>

        <Field label="City" htmlFor="city" required>
          <TextInput
            id="city"
            name="city"
            defaultValue={values.city}
            required
            maxLength={80}
          />
        </Field>

        <Field
          label="Province"
          htmlFor="province"
          required
          hint="Region and macro area are filled in automatically."
        >
          <Select
            id="province"
            name="province"
            value={province}
            onChange={(event) => handleProvinceChange(event.target.value)}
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

        <Field label="Macro-area" htmlFor="macroArea" required>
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

      <FormSection
        title="3. Contact and owners"
        description="Who to contact and who follows the project."
      >
        <Field label="Customer contact" htmlFor="contactName">
          <TextInput
            id="contactName"
            name="contactName"
            defaultValue={values.contactName ?? ""}
            maxLength={90}
          />
        </Field>

        <Field label="Phone" htmlFor="contactPhone">
          <TextInput
            id="contactPhone"
            name="contactPhone"
            type="tel"
            defaultValue={values.contactPhone ?? ""}
            maxLength={40}
          />
        </Field>

        <Field label="E-mail" htmlFor="contactEmail">
          <TextInput
            id="contactEmail"
            name="contactEmail"
            type="email"
            defaultValue={values.contactEmail ?? ""}
            maxLength={160}
          />
        </Field>

        <Field label="Responsible planner" htmlFor="plannerId">
          <Select id="plannerId" name="plannerId" defaultValue={values.plannerId ?? ""}>
            <option value="">Assign to me</option>
            {planners.map((planner) => (
              <option key={planner.id} value={planner.id}>
                {planner.fullName}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Installer supplier"
          htmlFor="supplierId"
          hint="Required in order to send the proposal."
        >
          <Select id="supplierId" name="supplierId" defaultValue={values.supplierId ?? ""}>
            <option value="">To assign</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
                {supplier.isMainInstaller ? " (main)" : ""}
              </option>
            ))}
          </Select>
        </Field>
      </FormSection>

      <FormSection
        title="4. Dates and constraints"
        description="The time window in which the work can be done."
        columns={3}
      >
        <Field label="Customer target date" htmlFor="customerTargetDate">
          <TextInput
            id="customerTargetDate"
            name="customerTargetDate"
            type="date"
            defaultValue={toDateInputValue(values.customerTargetDate)}
          />
        </Field>

        <Field label="Earliest date" htmlFor="earliestDate">
          <TextInput
            id="earliestDate"
            name="earliestDate"
            type="date"
            defaultValue={toDateInputValue(values.earliestDate)}
          />
        </Field>

        <Field label="Latest acceptable date" htmlFor="latestDate">
          <TextInput
            id="latestDate"
            name="latestDate"
            type="date"
            defaultValue={toDateInputValue(values.latestDate)}
          />
        </Field>

        <div className="sm:col-span-2 lg:col-span-3">
          <CheckboxField
            name="hasContractConstraint"
            label="There is a contractual constraint on the dates"
            defaultChecked={values.hasContractConstraint}
            hint="When selected, a delay may have contractual consequences."
          />
        </div>
      </FormSection>

      <FormSection title="5. Description" columns={1}>
        <Field label="Short description" htmlFor="description">
          <TextArea
            id="description"
            name="description"
            defaultValue={values.description ?? ""}
            maxLength={400}
            rows={3}
            placeholder="What will be installed, in which area, and any particular requirements."
          />
        </Field>
      </FormSection>

      <div>
        <button
          type="button"
          onClick={() => setShowAdvanced((value) => !value)}
          className="text-sm font-semibold text-brand-700 underline"
          aria-expanded={showAdvanced}
        >
          {showAdvanced ? "Hide advanced fields" : "Show advanced fields (optional)"}
        </button>

        {showAdvanced ? (
          <div className="mt-3 grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
            <Field label="External link" htmlFor="externalLink">
              <TextInput
                id="externalLink"
                name="externalLink"
                type="url"
                defaultValue={values.externalLink ?? ""}
                placeholder="https://..."
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Latitude" htmlFor="latitude">
                <TextInput
                  id="latitude"
                  name="latitude"
                  type="number"
                  step="0.000001"
                  defaultValue={values.latitude ?? ""}
                />
              </Field>
              <Field label="Longitude" htmlFor="longitude">
                <TextInput
                  id="longitude"
                  name="longitude"
                  type="number"
                  step="0.000001"
                  defaultValue={values.longitude ?? ""}
                />
              </Field>
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
        <SubmitButton size="grande">
          {mode === "creazione" ? "Create project" : "Save changes"}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
