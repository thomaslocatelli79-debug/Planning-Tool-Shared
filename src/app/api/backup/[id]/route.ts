import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/domain/permissions";
import { recordAudit } from "@/lib/services/audit";
import { resolveBackupDir } from "@/lib/services/backup";

/** Download di una copia di backup, riservato a chi gestisce i backup. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "backup.gestisci")) {
    return new Response("Access denied.", { status: 403 });
  }

  const { id } = await context.params;
  const record = await prisma.backupRecord.findUnique({ where: { id } });
  if (!record || record.status !== "COMPLETATO") {
    return new Response("Backup not found.", { status: 404 });
  }

  // Il file deve trovarsi nella cartella backups: nessun percorso arbitrario.
  const dir = resolveBackupDir();
  const filePath = path.resolve(dir, path.basename(record.filePath));
  if (!filePath.startsWith(dir) || !existsSync(filePath)) {
    return new Response("The backup file is no longer present.", { status: 404 });
  }

  const content = await readFile(filePath);

  await recordAudit(prisma, {
    userId: user.id,
    userLabel: user.fullName,
    action: "BACKUP_SCARICATO",
    entity: "BackupRecord",
    entityId: record.id,
    entityLabel: record.fileName,
    summary: `Backup scaricato: ${record.fileName}`,
  }).catch(() => undefined);

  return new Response(new Uint8Array(content), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${record.fileName}"`,
      "Content-Length": String(content.byteLength),
      "Cache-Control": "no-store",
    },
  });
}
