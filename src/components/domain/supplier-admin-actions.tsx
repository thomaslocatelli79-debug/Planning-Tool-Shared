"use client";

import { archiveSupplierAction, deleteSupplierAction } from "@/app/actions/suppliers";
import { QuickActionForm } from "@/components/ui/action-form";

export function SupplierAdminActions({
  supplierId,
  code,
  isActive,
}: {
  supplierId: string;
  code: string;
  isActive: boolean;
}) {
  return (
    <div className="flex flex-col items-end gap-1">
      {isActive ? (
        <QuickActionForm
          action={archiveSupplierAction}
          hidden={{ supplierId }}
          variant="secondario"
          confirmMessage={`Deactivate ${code}? The history is kept.`}
        >
          Deactivate
        </QuickActionForm>
      ) : null}
      <QuickActionForm
        action={deleteSupplierAction}
        hidden={{ supplierId, confirm: "CANCELLA" }}
        variant="pericolo"
        confirmMessage={`Delete ${code}? Only if it has no history. Otherwise the request will be refused.`}
      >
        Delete
      </QuickActionForm>
    </div>
  );
}
