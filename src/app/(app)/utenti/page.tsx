import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import {
  cancelPasswordResetRequestAction,
  resetUserPasswordAction,
  saveUserAction,
} from "@/app/actions/admin";
import { ActionForm, QuickActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Badge,
  Breadcrumb,
  Card,
  CardBody,
  CardHeader,
  CheckboxField,
  Field,
  PageHeader,
  Panel,
  TableWrapper,
  Td,
  TextInput,
  Th,
} from "@/components/ui";
import { ROLE_LABELS } from "@/lib/domain/labels";
import { asRole } from "@/lib/domain/coerce";
import { formatDateTime } from "@/lib/utils/dates";
import { countPendingPasswordResets } from "@/lib/services/password-reset";
import { UserRoleAndSupplierFields } from "@/components/domain/user-supplier-field";

export const metadata = { title: "Users" };

export default async function UsersPage() {
  await requirePermission("utenti.gestisci");

  const [users, suppliers, pendingCount, pendingRequests] = await Promise.all([
    prisma.user.findMany({
      where: { deletedAt: null },
      include: { supplier: { select: { name: true } } },
      orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
    }),
    prisma.supplier.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    countPendingPasswordResets(),
    prisma.passwordResetRequest.findMany({
      where: { status: "PENDING" },
      include: {
        user: { select: { id: true, fullName: true, email: true, username: true } },
      },
      orderBy: { requestedAt: "asc" },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Users"
        description="Create accounts and assign roles. Initial passwords are temporary."
        breadcrumb={
          <Breadcrumb
            items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Users" }]}
          />
        }
        actions={
          pendingCount > 0 ? (
            <Badge tone="giallo">Password requests: {pendingCount}</Badge>
          ) : null
        }
      />

      <Panel tone="blu" title="How passwords work">
        A temporary password is generated on creation and shown once. The user must
        change it at the first sign-in. If the Admin forgets the password, use
        &quot;Forgot password&quot;: the temporary password is sent to the secondary
        recovery mailbox (Settings / ADMIN_RECOVERY_EMAIL). For other users use
        &quot;Reset password&quot; or the requests on this page.
      </Panel>

      {pendingRequests.length > 0 ? (
        <Card className="mt-4" id="password-requests">
          <CardHeader
            title="Password reset requests"
            description={`${pendingRequests.length} pending.`}
          />
          <CardBody className="px-0 py-0">
            <TableWrapper caption="Pending password requests">
              <thead>
                <tr>
                  <Th>User</Th>
                  <Th>Request</Th>
                  <Th>Date</Th>
                  <Th>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {pendingRequests.map((request) => (
                  <tr key={request.id}>
                    <Td>
                      {request.user ? (
                        <>
                          <span className="font-semibold text-slate-900">
                            {request.user.fullName}
                          </span>
                          <p className="text-xs text-slate-500">
                            {request.user.email} - {request.user.username}
                          </p>
                        </>
                      ) : (
                        <span className="text-slate-600">{request.identifier}</span>
                      )}
                    </Td>
                    <Td>
                      <Badge tone="giallo">Password reset request</Badge>
                    </Td>
                    <Td>{formatDateTime(request.requestedAt)}</Td>
                    <Td>
                      <div className="flex flex-col gap-2">
                        {request.userId ? (
                          <QuickActionForm
                            action={resetUserPasswordAction}
                            hidden={{
                              userId: request.userId,
                              requestId: request.id,
                            }}
                            confirmMessage="Generate a new temporary password? Active sessions will be closed."
                          >
                            Reset password
                          </QuickActionForm>
                        ) : null}
                        <QuickActionForm
                          action={cancelPasswordResetRequestAction}
                          hidden={{ requestId: request.id }}
                          variant="neutro"
                          confirmMessage="Cancel this request?"
                        >
                          Cancel
                        </QuickActionForm>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrapper>
          </CardBody>
        </Card>
      ) : null}

      <Card className="mt-4">
        <CardHeader title="New user" />
        <CardBody>
          <ActionForm action={saveUserAction} resetOnSuccess>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Full name" htmlFor="fullName" required>
                <TextInput id="fullName" name="fullName" required maxLength={90} />
              </Field>
              <Field label="Email" htmlFor="email" required>
                <TextInput id="email" name="email" type="email" required maxLength={160} />
              </Field>
              <Field
                label="Username"
                htmlFor="username"
                required
                hint="Lower case, no spaces."
              >
                <TextInput id="username" name="username" required maxLength={60} />
              </Field>
              <UserRoleAndSupplierFields
                suppliers={suppliers}
                defaultRole="PLANNER"
              />
              <Field label="Phone" htmlFor="phone">
                <TextInput id="phone" name="phone" type="tel" maxLength={40} />
              </Field>
            </div>
            <CheckboxField name="isActive" label="User active" defaultChecked />
            <SubmitButton size="grande">Create user</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>

      <Card className="mt-4">
        <CardHeader title="Registered users" description={`${users.length} accounts.`} />
        <CardBody className="px-0 py-0">
          <TableWrapper caption="User list">
            <thead>
              <tr>
                <Th>User</Th>
                <Th>Role</Th>
                <Th>Supplier</Th>
                <Th>Last sign-in</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <Td>
                    <span className="font-semibold text-slate-900">{user.fullName}</span>
                    <p className="text-xs text-slate-500">
                      {user.email} - {user.username}
                    </p>
                  </Td>
                  <Td>{ROLE_LABELS[asRole(user.role)]}</Td>
                  <Td>{user.supplier?.name ?? "-"}</Td>
                  <Td>{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "never"}</Td>
                  <Td>
                    <div className="flex flex-col gap-1">
                      <Badge tone={user.isActive ? "verde" : "grigio"}>
                        {user.isActive ? "Active" : "Deactivated"}
                      </Badge>
                      {user.mustChangePassword ? (
                        <Badge tone="giallo">Password change required</Badge>
                      ) : null}
                      {user.lockedUntil && user.lockedUntil > new Date() ? (
                        <Badge tone="rosso">Temporarily locked</Badge>
                      ) : null}
                    </div>
                  </Td>
                  <Td>
                    <div className="flex flex-col gap-2">
                      <QuickActionForm
                        action={resetUserPasswordAction}
                        hidden={{ userId: user.id }}
                        confirmMessage="Generate a new temporary password? Active sessions will be closed."
                      >
                        Reset password
                      </QuickActionForm>
                      <details>
                        <summary className="cursor-pointer text-sm font-semibold text-brand-700">
                          Edit
                        </summary>
                        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                          <ActionForm action={saveUserAction}>
                            <input type="hidden" name="userId" value={user.id} />
                            <div className="grid gap-2">
                              <Field label="Name" htmlFor={`fullName-${user.id}`} required>
                                <TextInput
                                  id={`fullName-${user.id}`}
                                  name="fullName"
                                  defaultValue={user.fullName}
                                  required
                                />
                              </Field>
                              <Field label="Email" htmlFor={`email-${user.id}`} required>
                                <TextInput
                                  id={`email-${user.id}`}
                                  name="email"
                                  type="email"
                                  defaultValue={user.email}
                                  required
                                />
                              </Field>
                              <Field
                                label="Username"
                                htmlFor={`username-${user.id}`}
                                required
                              >
                                <TextInput
                                  id={`username-${user.id}`}
                                  name="username"
                                  defaultValue={user.username}
                                  required
                                />
                              </Field>
                              <UserRoleAndSupplierFields
                                suppliers={suppliers}
                                defaultRole={user.role}
                                defaultSupplierId={user.supplierId ?? ""}
                                roleId={`role-${user.id}`}
                                supplierId={`supplier-${user.id}`}
                              />
                              <Field label="Phone" htmlFor={`phone-${user.id}`}>
                                <TextInput
                                  id={`phone-${user.id}`}
                                  name="phone"
                                  defaultValue={user.phone ?? ""}
                                />
                              </Field>
                              <CheckboxField
                                name="isActive"
                                id={`isActive-${user.id}`}
                                label="User active"
                                defaultChecked={user.isActive}
                              />
                            </div>
                            <SubmitButton>Save</SubmitButton>
                          </ActionForm>
                        </div>
                      </details>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrapper>
        </CardBody>
      </Card>
    </>
  );
}
