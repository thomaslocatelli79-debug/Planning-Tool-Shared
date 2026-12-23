import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { can } from "@/lib/domain/permissions";
import { saveAvailabilityAction } from "@/app/actions/teams";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Breadcrumb,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Field,
  PageHeader,
  Select,
  TableWrapper,
  Td,
  TextInput,
  Th,
  buttonClass,
} from "@/components/ui";
import { AVAILABILITY_STATUSES, isInstallerRole } from "@/lib/domain/enums";
import {
  AVAILABILITY_STATUS_LABELS,
} from "@/lib/domain/labels";
import { asAvailabilityStatus } from "@/lib/domain/coerce";
import { InstallerAvailabilityCell } from "@/components/domain/installer-availability-cell";
import { formatTeamIdentity } from "@/lib/domain/team-identity";
import {
  formatDayShort,
  toDateInputValue,
  toDay,
  weekList,
} from "@/lib/utils/dates";

export const metadata = { title: "Crew availability" };

const WEEKS_AHEAD = 8;

export default async function AvailabilityPage({
  searchParams,
}: {
  searchParams: Promise<{ settimana?: string }>;
}) {
  const user = await requirePermission("squadre.visualizza");
  const { settimana } = await searchParams;
  const canUpdate = can(user.role, "disponibilita.aggiorna");
  const isInstaller = isInstallerRole(user.role);

  const weeks = weekList(toDay(new Date()), WEEKS_AHEAD);
  const [firstWeek] = weeks;
  if (!firstWeek) throw new Error("Unable to calculate the weeks.");
  const selectedWeek = weeks.find((week) => week.key === settimana) ?? firstWeek;

  const teams = await prisma.team.findMany({
    where: {
      deletedAt: null,
      ...(isInstaller && user.supplierId ? { supplierId: user.supplierId } : { isActive: true }),
    },
    include: {
      supplier: { select: { name: true } },
      availabilities: {
        where: {
          deletedAt: null,
          weekKey: { in: weeks.map((week) => week.key) },
        },
      },
    },
    orderBy: { code: "asc" },
  });

  return (
    <>
      <PageHeader
        title="Crew availability"
        description="Declare in a few seconds which crews are available and with how many technicians."
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Dashboard", href: "/dashboard" },
              { label: "Availability" },
            ]}
          />
        }
      />

      {teams.length === 0 ? (
        <EmptyState
          title="No active crew"
          description="Create a crew to declare its availability."
        />
      ) : (
        <>
          <Card className="mb-4">
            <CardHeader
              title="Overview of the coming weeks"
              description="Green: available. Amber: partial. Red: unavailable. Grey: not declared."
            />
            <CardBody className="px-0 py-0">
              <TableWrapper caption="Availability overview">
                <thead>
                  <tr>
                    <Th className="sticky left-0 z-10 bg-slate-50">Crew</Th>
                    {weeks.map((week) => (
                      <Th key={week.key} align="center">
                        <Link
                          href={`/disponibilita?settimana=${week.key}`}
                          className={
                            week.key === selectedWeek.key
                              ? "text-brand-800 underline"
                              : "underline"
                          }
                        >
                          {week.label}
                        </Link>
                        <span className="block font-normal normal-case text-slate-500">
                          {formatDayShort(week.start)}
                        </span>
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {teams.map((team) => (
                    <tr key={team.id}>
                      <Td className="sticky left-0 z-10 bg-white font-semibold">
                        {team.supplier.name}
                        <span className="block text-xs font-normal text-slate-700">
                          {team.name}
                        </span>
                        <span className="block text-[11px] font-normal text-slate-400">
                          {team.code}
                        </span>
                      </Td>
                      {weeks.map((week) => {
                        const row = team.availabilities.find(
                          (item) => item.weekKey === week.key,
                        );
                        const current = !team.isActive
                          ? "DISATTIVA"
                          : !row
                            ? "n.d."
                            : row.status === "NON_DISPONIBILE"
                              ? "INDISPONIBILE"
                              : row.status === "PARZIALE"
                                ? "PARZIALE"
                                : "ATTIVA";
                        return (
                          <Td key={week.key} align="center">
                            <InstallerAvailabilityCell
                              teamId={team.id}
                              teamLabel={formatTeamIdentity({
                                supplierName: team.supplier?.name,
                                teamName: team.name,
                                teamCode: team.code,
                              })}
                              weekKey={week.key}
                              startDate={week.start}
                              endDate={week.end}
                              current={current}
                              canEdit={canUpdate}
                            />
                          </Td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </TableWrapper>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={`Update week ${selectedWeek.label}`}
              description={`From ${formatDayShort(selectedWeek.start)} to ${formatDayShort(selectedWeek.end)}. Change the week from the table above.`}
              action={
                <div className="flex gap-2">
                  {weeks.slice(0, 4).map((week) => (
                    <Link
                      key={week.key}
                      href={`/disponibilita?settimana=${week.key}`}
                      className={buttonClass(
                        week.key === selectedWeek.key ? "primario" : "secondario",
                        "piccolo",
                      )}
                    >
                      {week.label}
                    </Link>
                  ))}
                </div>
              }
            />
            <CardBody className="space-y-4">
              {!canUpdate ? (
                <p className="text-sm font-medium text-slate-600">
                  Only the Installer, the Operations Manager and the Administrator can update availability.
                </p>
              ) : null}

              <ul className="space-y-3">
                {teams.map((team) => {
                  const existing = team.availabilities.find(
                    (item) => item.weekKey === selectedWeek.key,
                  );
                  const status = existing
                    ? asAvailabilityStatus(existing.status)
                    : "DISPONIBILE";
                  return (
                    <li
                      key={team.id}
                      className="rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <p className="mb-2 font-semibold text-slate-900">
                        {team.code} - {team.name}
                        <span className="ml-2 text-sm font-normal text-slate-500">
                          base {team.baseCity}, {team.defaultTechnicians} usual technicians
                        </span>
                      </p>
                      <ActionForm action={saveAvailabilityAction}>
                        <input type="hidden" name="teamId" value={team.id} />
                        <input type="hidden" name="weekKey" value={selectedWeek.key} />
                        <input
                          type="hidden"
                          name="startDate"
                          value={toDateInputValue(selectedWeek.start)}
                        />
                        <input
                          type="hidden"
                          name="endDate"
                          value={toDateInputValue(selectedWeek.end)}
                        />
                        <fieldset disabled={!canUpdate} className="contents">
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                            <Field
                              label="Availability"
                              htmlFor={`status-${team.id}`}
                              required
                            >
                              <Select
                                id={`status-${team.id}`}
                                name="status"
                                defaultValue={status}
                              >
                                {AVAILABILITY_STATUSES.map((value) => (
                                  <option key={value} value={value}>
                                    {AVAILABILITY_STATUS_LABELS[value]}
                                  </option>
                                ))}
                              </Select>
                            </Field>
                            <Field label="Technicians" htmlFor={`technicians-${team.id}`}>
                              <TextInput
                                id={`technicians-${team.id}`}
                                name="technicians"
                                type="number"
                                min={0}
                                defaultValue={
                                  existing?.technicians ?? team.defaultTechnicians
                                }
                              />
                            </Field>
                            <Field label="Expected area" htmlFor={`area-${team.id}`}>
                              <TextInput
                                id={`area-${team.id}`}
                                name="preferredArea"
                                defaultValue={existing?.preferredArea ?? ""}
                                maxLength={80}
                                placeholder="e.g. Lombardia"
                              />
                            </Field>
                            <Field label="Expected return" htmlFor={`return-${team.id}`}>
                              <TextInput
                                id={`return-${team.id}`}
                                name="returnDate"
                                type="date"
                                defaultValue={toDateInputValue(existing?.returnDate)}
                              />
                            </Field>
                            <Field label="Reason" htmlFor={`reason-${team.id}`}>
                              <TextInput
                                id={`reason-${team.id}`}
                                name="reason"
                                defaultValue={existing?.reason ?? ""}
                                maxLength={150}
                                placeholder="e.g. holiday, sick leave"
                              />
                            </Field>
                          </div>
                        </fieldset>
                        {canUpdate ? (
                          <SubmitButton>Save week {selectedWeek.label}</SubmitButton>
                        ) : null}
                      </ActionForm>
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
        </>
      )}
    </>
  );
}