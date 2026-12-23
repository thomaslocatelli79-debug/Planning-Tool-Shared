/**
 * Configurazione della navigazione v2 — Control Tower.
 * Voci primarie ridotte; pagine approfondite restano raggiungibili.
 */
import type { Role } from "@/lib/domain/enums";
import { isInstallerRole } from "@/lib/domain/enums";
import { can, type Permission } from "@/lib/domain/permissions";

export type NavItem = {
  href: string;
  label: string;
  icon: string;
  permission?: Permission;
  roles?: Role[];
  hideForRoles?: Role[];
};

export type NavGroup = { title: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    title: "Operations",
    items: [
      { href: "/planning", label: "Planning", icon: "calendar" },
      { href: "/da-fare", label: "To-do", icon: "clipboard" },
      {
        href: "/commesse",
        label: "Projects",
        icon: "folder",
        permission: "commesse.visualizza",
      },
      {
        href: "/fornitori",
        label: "Suppliers",
        icon: "users",
        permission: "fornitori.gestisci",
      },
      {
        href: "/squadre",
        label: "Crews",
        icon: "users",
        permission: "squadre.visualizza",
      },
      { href: "/problemi", label: "Issues", icon: "alert" },
    ],
  },
  {
    title: "More",
    items: [
      { href: "/calendario", label: "Classic calendar", icon: "calendar" },
      { href: "/proposte", label: "Proposals", icon: "handshake" },
      { href: "/disponibilita", label: "Availability", icon: "clipboard" },
      { href: "/manuale", label: "Manual", icon: "folder" },
      { href: "/dashboard", label: "KPI dashboard", icon: "home" },
      {
        href: "/kpi",
        label: "Report",
        icon: "chart",
        permission: "kpi.visualizza",
      },
    ],
  },
  {
    title: "Administration",
    items: [
      { href: "/notifiche", label: "Notifications", icon: "bell" },
      {
        href: "/utenti",
        label: "Users",
        icon: "shield",
        permission: "utenti.gestisci",
      },
      {
        href: "/personalizzazione",
        label: "Customisation",
        icon: "settings",
        permission: "personalizzazione.gestisci",
        roles: ["ADMIN"],
      },
      {
        href: "/impostazioni",
        label: "Settings",
        icon: "settings",
        permission: "impostazioni.gestisci",
      },
      {
        href: "/audit",
        label: "Activity log",
        icon: "history",
        permission: "audit.visualizza",
      },
      {
        href: "/backup",
        label: "Backup",
        icon: "database",
        permission: "backup.gestisci",
      },
    ],
  },
];

export function visibleNavGroups(role: Role): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    title: group.title,
    items: group.items.filter((item) => {
      if (item.hideForRoles?.includes(role)) return false;
      if (item.roles && !item.roles.includes(role)) return false;
      if (item.href === "/impostazioni") {
        return (
          can(role, "impostazioni.gestisci") ||
          can(role, "force_planning.configura")
        );
      }
      if (item.permission && !can(role, item.permission)) return false;
      return true;
    }),
  })).filter((group) => group.items.length > 0);
}

/** Voci principali mostrate nella barra compatta su smartphone. */
export function primaryMobileItems(role: Role): NavItem[] {
  const all = visibleNavGroups(role).flatMap((group) => group.items);
  const preferred = isInstallerRole(role)
    ? ["/planning", "/da-fare", "/commesse", "/problemi"]
    : ["/planning", "/da-fare", "/commesse", "/squadre"];
  return preferred
    .map((href) => all.find((item) => item.href === href))
    .filter((item): item is NavItem => Boolean(item));
}
