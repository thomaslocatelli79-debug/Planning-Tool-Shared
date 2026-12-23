import { prisma } from "@/lib/db";
import { requireReadyUser } from "@/lib/auth/guard";
import { redirect } from "next/navigation";
import { can } from "@/lib/domain/permissions";
import { updateForcePlanningSettingAction, updateSettingAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Breadcrumb,
  Card,
  CardBody,
  CardHeader,
  Field,
  InfoRow,
  PageHeader,
  Panel,
  Select,
  TextInput,
} from "@/components/ui";
import {
  SETTING_DEFINITIONS,
  SETTING_GROUP_LABELS,
  SETTING_KEYS,
  settingDefinition,
} from "@/lib/domain/settings";
import { env } from "@/lib/env";
import { formatDateTime } from "@/lib/utils/dates";
import { isCustomerMailTemplateKey } from "@/lib/services/customer-mail";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireReadyUser();
  const canAdminSettings = can(user.role, "impostazioni.gestisci");
  const canForceToggle = can(user.role, "force_planning.configura");
  if (!canAdminSettings && !canForceToggle) redirect("/403");

  const rows = await prisma.appSetting.findMany({
    include: { updatedBy: { select: { fullName: true } } },
  });
  const byKey = new Map(rows.map((row) => [row.key, row]));

  const groups = [...new Set(SETTING_DEFINITIONS.map((item) => item.group))];
  const forceDef = settingDefinition(SETTING_KEYS.forcePlanningEnabled);
  const forceValue =
    byKey.get(SETTING_KEYS.forcePlanningEnabled)?.value ??
    forceDef?.defaultValue ??
    "false";

  return (
    <>
      <PageHeader
        title="Settings"
        description="Application parameters. Changes apply to every user."
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Dashboard", href: "/dashboard" },
              { label: "Settings" },
            ]}
          />
        }
      />

      <Panel tone="blu" title="How they work">
        Each value is saved immediately and used by the application within a few
        seconds. Installation parameters (port, database folder, session secret) stay
        in the <code>.env</code> file on the server PC.
      </Panel>

      <div className="mt-4 space-y-4">
        {canForceToggle && forceDef ? (
          <Card>
            <CardHeader title="Force Planning" />
            <CardBody>
              <ActionForm action={updateForcePlanningSettingAction} messagePosition="sotto">
                <Field
                  label={forceDef.label}
                  htmlFor="setting-force-planning"
                  hint={forceDef.description}
                >
                  <Select
                    id="setting-force-planning"
                    name="value"
                    defaultValue={forceValue}
                  >
                    <option value="false">Disabled</option>
                    <option value="true">Enabled</option>
                  </Select>
                </Field>
                <SubmitButton>Save</SubmitButton>
              </ActionForm>
            </CardBody>
          </Card>
        ) : null}

        {canAdminSettings
          ? groups.map((group) => (
          <Card key={group}>
            <CardHeader title={SETTING_GROUP_LABELS[group] ?? group} />
            <CardBody className="space-y-4">
              {SETTING_DEFINITIONS.filter(
                (item) =>
                  item.group === group &&
                  item.key !== SETTING_KEYS.forcePlanningEnabled,
              ).map(
                (definition) => {
                  const row = byKey.get(definition.key);
                  const value = row?.value ?? definition.defaultValue;
                  const inputId = `setting-${definition.key}`;

                  return (
                    <div
                      key={definition.key}
                      className="rounded-lg border border-slate-200 p-3"
                    >
                      <ActionForm action={updateSettingAction} messagePosition="sotto">
                        <input type="hidden" name="key" value={definition.key} />
                        <Field
                          label={definition.label}
                          htmlFor={inputId}
                          hint={definition.description}
                        >
                          {definition.valueType === "BOOLEANO" ? (
                            <Select id={inputId} name="value" defaultValue={value}>
                              <option value="true">On</option>
                              <option value="false">Off</option>
                            </Select>
                          ) : definition.valueType === "NUMERO" ? (
                            <TextInput
                              id={inputId}
                              name="value"
                              type="number"
                              inputMode="numeric"
                              min={definition.min}
                              max={definition.max}
                              defaultValue={value}
                            />
                          ) : (
                            <TextInput
                              id={inputId}
                              name="value"
                              defaultValue={value}
                              maxLength={120}
                            />
                          )}
                        </Field>
                        <div className="flex flex-wrap items-center gap-3">
                          <SubmitButton>Save</SubmitButton>
                          {row?.updatedBy ? (
                            <span className="text-xs text-slate-500">
                              Last change: {row.updatedBy.fullName} -{" "}
                              {formatDateTime(row.updatedAt)}
                            </span>
                          ) : null}
                        </div>
                      </ActionForm>
                    </div>
                  );
                },
              )}
            </CardBody>
          </Card>
        ))
          : null}

        {canAdminSettings ? (
          <Panel
            tone="blu"
            title="Customer communication"
            className="customer-mail-templates-impostazioni-link"
          >
            The Master Mail sheet is managed in{" "}
            <strong>CUSTOMISATION → MASTER MAIL SHEET</strong>.
            <a
              href="/personalizzazione#scheda-master-mail"
              className="mt-2 inline-flex min-h-9 items-center rounded-md border border-sky-300 bg-white px-3 text-sm font-semibold text-slate-900"
              data-testid="customer-mail-templates-impostazioni-link"
            >
              Open Master Mail sheet
            </a>
          </Panel>
        ) : null}

        {canAdminSettings &&
        rows.some(
          (row) =>
            !settingDefinition(row.key) && !isCustomerMailTemplateKey(row.key),
        ) ? (
          <Panel tone="giallo" title="Unrecognised settings">
            Some settings stored in the database are not part of this version&apos;s
            catalogue and are ignored:{" "}
            {rows
              .filter(
                (row) =>
                  !settingDefinition(row.key) &&
                  !isCustomerMailTemplateKey(row.key),
              )
              .map((row) => row.key)
              .join(", ")}
            .
          </Panel>
        ) : null}

        {canAdminSettings ? (
        <Card>
          <CardHeader
            title="Technical configuration (read only)"
            description="Values read from the .env file on the server PC."
          />
          <CardBody>
            <dl className="divide-y divide-slate-100">
              <InfoRow label="Port">{env.port}</InfoRow>
              <InfoRow label="Database">{env.databaseUrl}</InfoRow>
              <InfoRow label="HTTPS-only cookie">
                {env.cookieSecure ? "On" : "Off (local network)"}
              </InfoRow>
              <InfoRow label="Allowed sign-in attempts">
                {env.loginMaxAttempts} then a lock of {env.loginLockMinutes} minutes
              </InfoRow>
              <InfoRow label="Environment">
                {env.isProduction ? "Production" : "Development"}
              </InfoRow>
            </dl>
          </CardBody>
        </Card>
        ) : null}
      </div>
    </>
  );
}
