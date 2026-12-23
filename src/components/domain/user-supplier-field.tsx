"use client";

import { useState } from "react";
import { Field, Select } from "@/components/ui";
import { ROLES, isInstallerRole } from "@/lib/domain/enums";
import { ROLE_LABELS } from "@/lib/domain/labels";

/** Ruolo e fornitore derivano la stessa regola: Installatore → fornitore obbligatorio. */
export function UserRoleAndSupplierFields({
  suppliers,
  defaultRole = "PLANNER",
  defaultSupplierId,
  roleId = "role",
  supplierId = "supplierId",
}: {
  suppliers: Array<{ id: string; name: string }>;
  defaultRole?: string;
  defaultSupplierId?: string;
  roleId?: string;
  supplierId?: string;
}) {
  const [role, setRole] = useState(defaultRole);
  const required = isInstallerRole(role);
  return (
    <>
      <Field label="Role" htmlFor={roleId} required>
        <Select
          id={roleId}
          name="role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          {ROLES.map((code) => (
            <option key={code} value={code}>
              {ROLE_LABELS[code]}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Supplier"
        htmlFor={supplierId}
        required={required}
        optional={!required}
        hint={
          required ? "Required for the Installer role." : undefined
        }
      >
        <Select
          id={supplierId}
          name="supplierId"
          defaultValue={defaultSupplierId ?? ""}
          required={required}
        >
          <option value="">
            {required ? "Select a supplier…" : "None"}
          </option>
          {suppliers.map((supplier) => (
            <option key={supplier.id} value={supplier.id}>
              {supplier.name}
            </option>
          ))}
        </Select>
      </Field>
    </>
  );
}
