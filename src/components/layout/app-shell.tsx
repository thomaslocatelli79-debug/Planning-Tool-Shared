/**
 * Struttura dell'applicazione: navigazione laterale su desktop, barra
 * compatta su smartphone, intestazione con utente e notifiche.
 * Full view Planning: gestito da AppShellFrame (nasconde chrome).
 */
import { Suspense, type ReactNode } from "react";
import type { CurrentUser } from "@/lib/auth/guard";
import { ROLE_LABELS } from "@/lib/domain/labels";
import { organizationLabels } from "@/lib/services/settings";
import { AppShellFrame } from "./app-shell-frame";
import { primaryMobileItems, visibleNavGroups } from "./nav";

export async function AppShell({
  user,
  unreadCount,
  pendingPasswordResets = 0,
  children,
}: {
  user: CurrentUser;
  unreadCount: number;
  pendingPasswordResets?: number;
  children: ReactNode;
}) {
  const groups = visibleNavGroups(user.role);
  const quickItems = primaryMobileItems(user.role);
  const labels = await organizationLabels();

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50" aria-busy="true" />
      }
    >
      <AppShellFrame
        groups={groups}
        quickItems={quickItems}
        unreadCount={unreadCount}
        pendingPasswordResets={pendingPasswordResets}
        userFullName={user.fullName}
        userRoleLabel={ROLE_LABELS[user.role]}
        supplierName={user.supplierName}
        companyLabel={labels.company}
        installerLabel={labels.installer}
      >
        {children}
      </AppShellFrame>
    </Suspense>
  );
}
