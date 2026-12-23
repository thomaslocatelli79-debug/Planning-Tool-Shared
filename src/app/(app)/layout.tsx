import { requireReadyUser } from "@/lib/auth/guard";
import { AppShell } from "@/components/layout/app-shell";
import { countUnread } from "@/lib/services/notifications";
import { countPendingPasswordResets } from "@/lib/services/password-reset";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireReadyUser();
  const unreadCount = await countUnread(user.id);
  const pendingPasswordResets =
    user.role === "ADMIN" ? await countPendingPasswordResets() : 0;

  return (
    <AppShell
      user={user}
      unreadCount={unreadCount}
      pendingPasswordResets={pendingPasswordResets}
    >
      {children}
    </AppShell>
  );
}
