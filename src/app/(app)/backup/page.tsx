import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { createBackupAction, restoreBackupAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Badge,
  Breadcrumb,
  buttonClass,
  Card,
  CardBody,
  CardHeader,
  CheckboxField,
  EmptyState,
  Field,
  InfoRow,
  PageHeader,
  Panel,
  TableWrapper,
  Td,
  TextInput,
  Th,
} from "@/components/ui";
import {
  formatBytes,
  listBackupFiles,
  resolveBackupDir,
  resolveDatabasePath,
} from "@/lib/services/backup";
import { loadSystemHealth } from "@/lib/services/system-health";
import { env } from "@/lib/env";
import { settings } from "@/lib/services/settings";
import { formatDateTime } from "@/lib/utils/dates";

export const metadata = { title: "Backup" };

export default async function BackupPage() {
  await requirePermission("backup.gestisci");

  const [records, files, retention, health] = await Promise.all([
    prisma.backupRecord.findMany({
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    listBackupFiles(),
    settings.backupRetention(),
    loadSystemHealth(),
  ]);

  const known = new Set(records.map((record) => record.fileName));
  const orphanFiles = files.filter((file) => !known.has(file));
  const overallLabel =
    health.overall === "verde"
      ? "Healthy"
      : health.overall === "arancio"
        ? "Attention required"
        : "Action required";

  return (
    <>
      <PageHeader
        title="Backup and restore"
        description="Database safety copy. Recommended before every important change."
        breadcrumb={
          <Breadcrumb
            items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Backup" }]}
          />
        }
      />

      <Card className="mb-4" data-testid="system-health">
        <CardHeader
          title="SYSTEM HEALTH"
          description="Operational checks for the Admin (disk, database, backup)."
          action={
            <Badge
              tone={
                health.overall === "verde"
                  ? "verde"
                  : health.overall === "arancio"
                    ? "giallo"
                    : "rosso"
              }
            >
              {overallLabel}
            </Badge>
          }
        />
        <CardBody>
          <dl className="mb-3 grid gap-2 sm:grid-cols-2">
            <InfoRow label="Latest local backup">
              {health.lastLocalBackupAt
                ? formatDateTime(health.lastLocalBackupAt)
                : "None"}
            </InfoRow>
            <InfoRow label="Latest secondary backup">
              {health.secondaryConfigured
                ? health.lastSecondaryBackupAt
                  ? formatDateTime(health.lastSecondaryBackupAt)
                  : "None succeeded"
                : "Not configured"}
            </InfoRow>
          </dl>
          <ul className="space-y-2 text-sm">
            {health.items.map((item) => (
              <li key={item.code} className="flex items-start gap-2">
                <Badge
                  tone={
                    item.tone === "verde"
                      ? "verde"
                      : item.tone === "arancio"
                        ? "giallo"
                        : "rosso"
                  }
                >
                  {item.tone === "verde"
                    ? "OK"
                    : item.tone === "arancio"
                      ? "Attention"
                      : "Critical"}
                </Badge>
                <span>
                  <strong>{item.label}:</strong> {item.detail}
                </span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Panel tone="giallo" title="Before restoring">
        Restore replaces all current data with the selected backup. A safety copy of the
        previous state is created automatically. Tell the other users: after the restore
        they must reload the page. For maximum safety use <code>scripts\restore.ps1</code>{" "}
        with the application stopped.
      </Panel>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Create a backup now"
            description="It takes a few seconds and does not interrupt the work."
          />
          <CardBody>
            <ActionForm action={createBackupAction} resetOnSuccess>
              <Field
                label="Note (optional)"
                htmlFor="note"
                hint="e.g. before the March update."
              >
                <TextInput id="note" name="note" maxLength={150} />
              </Field>
              <SubmitButton size="grande">Create backup</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Configuration" />
          <CardBody>
            <dl className="divide-y divide-slate-100">
              <InfoRow label="Database">{resolveDatabasePath()}</InfoRow>
              <InfoRow label="Backup folder">{resolveBackupDir()}</InfoRow>
              <InfoRow label="Secondary backup">
                {env.backupSecondaryPath || "Not configured (BACKUP_SECONDARY_PATH)"}
              </InfoRow>
              <InfoRow label="Copies kept">
                {retention} (change it in{" "}
                <Link href="/impostazioni" className="underline">
                  Settings
                </Link>
                )
              </InfoRow>
              <InfoRow label="Recorded backups">{records.length}</InfoRow>
            </dl>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Available backups" />
        <CardBody className="px-0 py-0">
          {records.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No backups yet"
                description="Create the first backup with the button above."
              />
            </div>
          ) : (
            <TableWrapper caption="Backup list">
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>File</Th>
                  <Th align="right">Size</Th>
                  <Th>Author</Th>
                  <Th>Status</Th>
                  <Th>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => {
                  const usable = record.status === "COMPLETATO";
                  return (
                    <tr key={record.id}>
                      <Td className="whitespace-nowrap">
                        {formatDateTime(record.createdAt)}
                      </Td>
                      <Td>
                        <span className="break-all">{record.fileName}</span>
                        {record.note ? (
                          <p className="text-xs text-slate-500">{record.note}</p>
                        ) : null}
                        {record.errorMessage ? (
                          <p className="text-xs text-rose-700">{record.errorMessage}</p>
                        ) : null}
                        {record.secondaryStatus === "FAILED" ? (
                          <p className="text-xs text-amber-800">
                            Secondary copy failed: {record.secondaryError ?? "error"}
                          </p>
                        ) : null}
                        {record.secondaryStatus === "OK" ? (
                          <p className="text-xs text-emerald-800">Secondary OK</p>
                        ) : null}
                      </Td>
                      <Td align="right">
                        {record.sizeBytes > 0 ? formatBytes(record.sizeBytes) : "-"}
                      </Td>
                      <Td>{record.createdByLabel}</Td>
                      <Td>
                        <div className="flex flex-col gap-1">
                          <Badge
                            tone={
                              record.status === "COMPLETATO"
                                ? "verde"
                                : record.status === "ERRORE"
                                  ? "rosso"
                                  : "grigio"
                            }
                          >
                            {record.status === "COMPLETATO"
                              ? "Completed"
                              : record.status === "ERRORE"
                                ? "Error"
                                : "Removed"}
                          </Badge>
                          {record.restoredAt ? (
                            <Badge tone="blu">
                              Restored on {formatDateTime(record.restoredAt)}
                            </Badge>
                          ) : null}
                          <Badge tone="grigio">
                            {record.kind === "MANUALE" ? "Manual" : "Automatic"}
                          </Badge>
                        </div>
                      </Td>
                      <Td>
                        {usable ? (
                          <div className="flex flex-col gap-2">
                            <Link
                              href={`/api/backup/${record.id}`}
                              className={buttonClass("secondario", "piccolo")}
                              prefetch={false}
                            >
                              Download
                            </Link>
                            <details>
                              <summary className="cursor-pointer text-sm font-semibold text-rose-700">
                                Restore
                              </summary>
                              <div className="mt-2 rounded-lg border-2 border-rose-200 bg-rose-50 p-2">
                                <ActionForm action={restoreBackupAction}>
                                  <input
                                    type="hidden"
                                    name="backupId"
                                    value={record.id}
                                  />
                                  <p className="text-xs text-rose-900">
                                    All current data will be replaced with the data from{" "}
                                    {formatDateTime(record.createdAt)}.
                                  </p>
                                  <CheckboxField
                                    name="confirm"
                                    id={`confirm-${record.id}`}
                                    label="I confirm that I want to restore this backup"
                                    value="si"
                                  />
                                  <SubmitButton
                                    variant="pericolo"
                                    confirmMessage="Final confirmation: restore the database from this backup?"
                                  >
                                    Restore now
                                  </SubmitButton>
                                </ActionForm>
                              </div>
                            </details>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">Not available</span>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrapper>
          )}
        </CardBody>
      </Card>

      {orphanFiles.length > 0 ? (
        <Panel tone="grigio" className="mt-4" title="Files in the backups folder">
          These files were not created by the application (for example by the PowerShell
          scripts): {orphanFiles.join(", ")}. To restore them use{" "}
          <code>scripts\restore.ps1</code>.
        </Panel>
      ) : null}
    </>
  );
}
