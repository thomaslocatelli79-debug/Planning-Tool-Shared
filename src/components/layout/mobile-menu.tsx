"use client";

/** Menu compatto per smartphone e tablet, apribile dalla barra superiore. */
import { useState } from "react";
import { Menu, X } from "lucide-react";
import type { NavGroup } from "./nav";
import { SidebarLink } from "./sidebar-link";

export function MobileMenu({
  groups,
  unreadCount,
  pendingPasswordResets = 0,
}: {
  groups: NavGroup[];
  unreadCount: number;
  pendingPasswordResets?: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="menu-mobile"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800"
      >
        {open ? (
          <X className="size-5" aria-hidden="true" />
        ) : (
          <Menu className="size-5" aria-hidden="true" />
        )}
        Menu
      </button>

      {open ? (
        <nav
          id="menu-mobile"
          aria-label="Main navigation"
          className="absolute inset-x-0 top-16 z-40 max-h-[75vh] overflow-y-auto border-b border-slate-200 bg-white px-3 pb-4 pt-2 shadow-lg"
        >
          {groups.map((group) => (
            <div key={group.title} className="mb-3">
              <p className="px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-500">
                {group.title}
              </p>
              <div className="space-y-1">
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
                    onNavigate={() => setOpen(false)}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
