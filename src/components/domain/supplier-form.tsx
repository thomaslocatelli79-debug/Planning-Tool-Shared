"use client";

/**
 * Anagrafica fornitore (installatore / subappaltatore).
 * In creazione puo' generare anche la prima squadra.
 */
import { useState } from "react";
import { saveSupplierAction } from "@/app/actions/suppliers";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  CheckboxField,
  Field,
  FormSection,
  Select,
  TextArea,
  TextInput,
} from "@/components/ui";
import { PROVINCE_CODES, PROVINCES } from "@/lib/domain/geo";

export type SupplierFormValues = {
  id?: string;
  code: string;
  name: string;
  city: string;
  province: string;
  contactName: string;
  phone: string;
  email: string;
  notes: string;
  defaultTechniciansPerTeam: number;
  isActive: boolean;
  createFirstTeam: boolean;
  teamCode: string;
  teamName: string;
  leadName: string;
};

export function SupplierForm({
  values,
  mode,
}: {
  values: SupplierFormValues;
  mode: "creazione" | "modifica";
}) {
  const [createTeam, setCreateTeam] = useState(
    mode === "creazione" ? values.createFirstTeam : false,
  );
  const [code, setCode] = useState(values.code);

  return (
    <ActionForm action={saveSupplierAction} className="space-y-6" resetOnSuccess={mode === "creazione"}>
      {values.id ? <input type="hidden" name="supplierId" value={values.id} /> : null}

      <FormSection title="Identification" columns={2}>
        <Field
          label="Supplier code"
          htmlFor="code"
          required
          hint="Stable identifier, e.g. SUB001"
        >
          <TextInput
            id="code"
            name="code"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            required
            maxLength={20}
            autoComplete="off"
          />
        </Field>
        <Field label="Supplier name" htmlFor="name" required>
          <TextInput
            id="name"
            name="name"
            defaultValue={values.name}
            required
            maxLength={120}
          />
        </Field>
        <Field label="Contact" htmlFor="contactName">
          <TextInput
            id="contactName"
            name="contactName"
            defaultValue={values.contactName}
            maxLength={90}
          />
        </Field>
        <Field label="Phone" htmlFor="phone">
          <TextInput
            id="phone"
            name="phone"
            type="tel"
            defaultValue={values.phone}
            maxLength={40}
          />
        </Field>
        <Field label="Email" htmlFor="email">
          <TextInput
            id="email"
            name="email"
            type="email"
            defaultValue={values.email}
            maxLength={120}
          />
        </Field>
        <Field
          label="Usual technicians per crew"
          htmlFor="defaultTechniciansPerTeam"
          required
          hint="Sole trader: 1 — Typical crew: 2"
        >
          <TextInput
            id="defaultTechniciansPerTeam"
            name="defaultTechniciansPerTeam"
            type="number"
            min={1}
            max={50}
            defaultValue={values.defaultTechniciansPerTeam}
            required
          />
        </Field>
      </FormSection>

      <FormSection title="Operating base" columns={2}>
        <Field
          label="Base city"
          htmlFor="city"
          required={createTeam}
          hint={createTeam ? "Required if you create the first crew" : undefined}
        >
          <TextInput
            id="city"
            name="city"
            defaultValue={values.city}
            required={createTeam}
            maxLength={80}
          />
        </Field>
        <Field
          label="Province"
          htmlFor="province"
          required={createTeam}
          hint={createTeam ? "Required if you create the first crew" : undefined}
        >
          <Select
            id="province"
            name="province"
            defaultValue={values.province}
            required={createTeam}
          >
            <option value="">Choose...</option>
            {PROVINCE_CODES.map((item) => (
              <option key={item} value={item}>
                {item} - {PROVINCES[item]?.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Notes" htmlFor="notes" className="sm:col-span-2">
          <TextArea
            id="notes"
            name="notes"
            defaultValue={values.notes}
            maxLength={150}
            rows={2}
          />
        </Field>
      </FormSection>

      {mode === "creazione" ? (
        <FormSection title="First crew" columns={2}>
          <div className="sm:col-span-2 flex items-start gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
            <input
              id="createFirstTeam"
              name="createFirstTeam"
              type="checkbox"
              checked={createTeam}
              onChange={(event) => setCreateTeam(event.target.checked)}
              className="mt-0.5 size-5 rounded border-slate-400 text-brand-600 focus:ring-brand-600"
            />
            <label htmlFor="createFirstTeam" className="text-sm font-medium text-slate-800">
              Also create the first crew
              <span className="mt-0.5 block text-xs font-normal text-slate-500">
                Recommended: you can plan immediately without going back to Crews.
              </span>
            </label>
          </div>
          {createTeam ? (
            <>
              <Field
                label="Crew code"
                htmlFor="teamCode"
                hint={`Default: ${code || "CODE"}-T01`}
              >
                <TextInput
                  id="teamCode"
                  name="teamCode"
                  defaultValue={values.teamCode}
                  placeholder={code ? `${code}-T01` : "SUB001-T01"}
                  maxLength={20}
                />
              </Field>
              <Field label="Crew name" htmlFor="teamName">
                <TextInput
                  id="teamName"
                  name="teamName"
                  defaultValue={values.teamName || "Squadra 1"}
                  maxLength={80}
                />
              </Field>
              <Field
                label="Crew lead"
                htmlFor="leadName"
                hint="If empty, the contact or the supplier name is used"
              >
                <TextInput
                  id="leadName"
                  name="leadName"
                  defaultValue={values.leadName}
                  maxLength={90}
                />
              </Field>
            </>
          ) : null}
        </FormSection>
      ) : (
        <input type="hidden" name="createFirstTeam" value="false" />
      )}

      <FormSection title="Status" columns={1}>
        <CheckboxField
          name="isActive"
          label="Supplier active"
          hint="Deactivating does not delete the history."
          defaultChecked={values.isActive}
        />
      </FormSection>

      <SubmitButton size="grande">
        {mode === "creazione" ? "Create supplier" : "Save supplier"}
      </SubmitButton>
    </ActionForm>
  );
}
