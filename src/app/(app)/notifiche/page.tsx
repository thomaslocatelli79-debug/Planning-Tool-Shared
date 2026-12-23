import Link from "next/link";
import { BellRing } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireReadyUser } from "@/lib/auth/guard";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/admin";
import { ActionForm, QuickActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Badge,
  Breadcrumb,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import { NOTIFICATION_TYPE_LABELS } from "@/lib/domain/labels";
import type { Tone } from "@/lib/domain/enums";
import { formatDateTime } from "@/lib/utils/dates";

export const metadata = { title: "Notifications" };

const SEVERITY_TONES: Record<string, Tone> = {
  INFORMAZIONE: "blu",
  AVVISO: "giallo",
  CRITICO: "rosso",
};

export default async function NotificationsPage() {
  const user = await requireReadyUser();

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: [{ isRead: "asc" }, { createdAt: "desc" }],
    take: 100,
  });

  const unread = notifications.filter((notification) => !notification.isRead);

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Internal updates: no email is required."
        breadcrumb={
          <Breadcrumb
            items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Notifications" }]}
          />
        }
        actions={
          unread.length > 0 ? (
            <ActionForm action={markAllNotificationsReadAction} className="space-y-0">
              <SubmitButton variant="secondario">Mark all as read</SubmitButton>
            </ActionForm>
          ) : null
        }
      />

      <Card>
        <CardHeader
          title={unread.length > 0 ? `${unread.length} notifications to read` : "All read"}
          icon={<BellRing className="size-5 text-brand-600" aria-hidden="true" />}
        />
        <CardBody>
          {notifications.length === 0 ? (
            <EmptyState
              title="No notifications"
              description="You will be notified when a proposal, an issue or a date change arrives."
            />
          ) : (
            <ul className="space-y-2">
              {notifications.map((notification) => (
                <li
                  key={notification.id}
                  className={`rounded-xl border p-3 ${
                    notification.isRead
                      ? "border-slate-200 bg-white"
                      : "border-brand-300 bg-brand-50"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{notification.title}</p>
                      {notification.body ? (
                        <p className="text-sm text-slate-700">{notification.body}</p>
                      ) : null}
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDateTime(notification.createdAt)} -{" "}
                        {NOTIFICATION_TYPE_LABELS[
                          notification.type as keyof typeof NOTIFICATION_TYPE_LABELS
                        ] ?? notification.type}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={SEVERITY_TONES[notification.severity] ?? "blu"}>
                        {notification.isRead ? "Read" : "Unread"}
                      </Badge>
                      {notification.link ? (
                        <Link
                          href={notification.link}
                          className="text-sm font-semibold text-brand-700 underline"
                        >
                          Open
                        </Link>
                      ) : null}
                      {!notification.isRead ? (
                        <QuickActionForm
                          action={markNotificationReadAction}
                          hidden={{ notificationId: notification.id }}
                        >
                          Mark as read
                        </QuickActionForm>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </>
  );
}
