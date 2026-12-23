"use client";

/**
 * Frame layout: in Full view Planning nasconde sidebar, header e menu mobile.
 */
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Bell, LogOut, Maximize2, Minimize2, UserCircle2 } from "lucide-react";
import type { ReactNode } from "react";
import { logoutAction } from "@/app/actions/auth";
import { buttonClass } from "@/components/ui";
import { MobileMenu } from "./mobile-menu";
import { SidebarLink } from "./sidebar-link";
import { PRODUCT_NAME } from "@/lib/domain/product-branding";
import type { NavGroup, NavItem } from "./nav";

export function AppShellFrame({
  groups,
  quickItems,
  unreadCount,
  pendingPasswordResets,
  userFullName,
  userRoleLabel,
  supplierName,
  companyLabel,
  installerLabel,
  children,
}: {
  groups: NavGroup[];
  quickItems: NavItem[];
  unreadCount: number;
  pendingPasswordResets: number;
  userFullName: string;
  userRoleLabel: string;
  supplierName: string | null;
  companyLabel: string;
  installerLabel: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const fullView =
    pathname.startsWith("/planning") && searchParams.get("full") === "1";

  if (fullView) {
    const exitParams = new URLSearchParams(searchParams.toString());
    exitParams.delete("full");
    const exitHref = exitParams.size
      ? `/planning?${exitParams.toString()}`
      : "/planning";

    return (
      <div className="flex min-h-screen flex-col bg-slate-100">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
          <p className="text-sm font-semibold text-slate-800">
            Planning — Full view
          </p>
          <Link
            href={exitHref}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Minimize2 className="size-4" aria-hidden />
            Exit full view
          </Link>
        </div>
        <main id="contenuto" className="min-w-0 flex-1 p-2 sm:p-3">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:flex">
      <a
        href="#contenuto"
        className="sr-only-focusable absolute left-2 top-2 z-50 rounded bg-white px-3 py-2 text-sm font-semibold text-brand-700 shadow"
      >
        Skip to main content
      </a>

      <aside className="no-print hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:flex lg:flex-col">
        <div className="border-b border-slate-200 bg-[linear-gradient(180deg,#0b1f33_0%,#12304d_100%)] px-4 py-4">
          <Link href="/planning" className="block">
            <img
              src="/brand/logo-horizontal-dark.svg"
              alt={PRODUCT_NAME}
              data-testid="app-header-brand"
              className="h-9 w-auto"
            />
            <p className="mt-1 text-xs text-slate-300">
              Shared installation planning
            </p>
          </Link>
        </div>

        <nav
          aria-label="Main navigation"
          className="flex-1 space-y-4 overflow-y-auto px-3 py-4"
        >
          {groups.map((group) => (
            <div key={group.title}>
              <p className="px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-500">
                {group.title}
              </p>
              <div className="mt-1 space-y-1">
                {group.items.map((item) => (
                  <SidebarLink
                    key={item.href}
                    href={item.href}
                    label={
                      item.href === "/utenti" && pendingPasswordResets > 0
                        ? `Users (Password requests: ${pendingPasswordResets})`
                        : item.label
                    }
                    icon={item.icon}
                    badge={
                      item.href === "/notifiche"
                        ? unreadCount
                        : item.href === "/utenti" && pendingPasswordResets > 0
                          ? pendingPasswordResets
                          : undefined
                    }
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-200 px-3 py-3">
          <div className="mb-2 flex items-center gap-2 px-1">
            <UserCircle2
              className="size-8 shrink-0 text-slate-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {userFullName}
              </p>
              <p className="truncate text-xs text-slate-600">
                {userRoleLabel}
                {supplierName ? ` - ${supplierName}` : ""}
              </p>
            </div>
          </div>
          <form action={logoutAction}>
            <button
              type="submit"
              className={buttonClass("secondario", "normale", "w-full")}
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <MobileMenu
              groups={groups}
              unreadCount={unreadCount}
              pendingPasswordResets={pendingPasswordResets}
            />
            <Link href="/planning" className="min-w-0 lg:hidden">
              <img
                src="/brand/logo-mark.svg"
                alt={PRODUCT_NAME}
                data-testid="app-header-brand-mobile"
                className="size-8"
              />
            </Link>
            <p className="hidden text-sm text-slate-600 lg:block">
              {companyLabel} and {installerLabel}: shared planning
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {pathname.startsWith("/planning") ? (
              <Link
                href={`/planning?${new URLSearchParams({
                  ...Object.fromEntries(searchParams.entries()),
                  full: "1",
                }).toString()}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                title="Full view"
              >
                <Maximize2 className="size-4" aria-hidden />
                <span className="hidden sm:inline">Full view</span>
              </Link>
            ) : null}
            <Link
              href="/notifiche"
              className="relative inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              aria-label={
                unreadCount > 0
                  ? `Notifications: ${unreadCount} unread`
                  : "Notifications: none unread"
              }
            >
              <Bell className="size-5" aria-hidden="true" />
              <span className="hidden sm:inline">Notifications</span>
              {unreadCount > 0 ? (
                <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-xs font-bold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              ) : null}
            </Link>
            <form action={logoutAction} className="lg:hidden">
              <button
                type="submit"
                className={buttonClass("secondario", "normale")}
                aria-label="Sign out"
              >
                <LogOut className="size-5" aria-hidden="true" />
              </button>
            </form>
          </div>
        </header>

        <main id="contenuto" className="min-w-0 flex-1 px-3 py-5 sm:px-6 sm:py-6">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>

        <nav
          aria-label="Shortcuts"
          className="no-print sticky bottom-0 z-30 grid grid-cols-4 gap-1 border-t border-slate-200 bg-white px-2 py-1.5 lg:hidden"
        >
          {quickItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-12 flex-col items-center justify-center rounded-lg px-1 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              {item.label.split(" ")[0]}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
