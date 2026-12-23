import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Liveness per il launcher desktop. Nessun dato sensibile, nessuna auth. */
export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      service: "planning-tool",
      time: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
