import { NextResponse } from "next/server";
import { requireReadyUser } from "@/lib/auth/guard";
import { can } from "@/lib/domain/permissions";
import { buildSupplierTemplateBuffer } from "@/lib/services/supplier-import";

export async function GET() {
  const user = await requireReadyUser();
  if (!can(user.role, "fornitori.importa")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const buffer = await buildSupplierTemplateBuffer();
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="template-fornitori-planning-tool.xlsx"',
    },
  });
}
