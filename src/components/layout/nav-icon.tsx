import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarDays,
  ClipboardList,
  Database,
  FolderKanban,
  Handshake,
  History,
  Home,
  Settings,
  Shield,
  Users,
} from "lucide-react";

const ICONS = {
  home: Home,
  folder: FolderKanban,
  calendar: CalendarDays,
  handshake: Handshake,
  alert: AlertTriangle,
  users: Users,
  clipboard: ClipboardList,
  chart: BarChart3,
  bell: Bell,
  shield: Shield,
  settings: Settings,
  history: History,
  database: Database,
} as const;

export function NavIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name as keyof typeof ICONS] ?? Home;
  return <Icon className={className} aria-hidden="true" />;
}
