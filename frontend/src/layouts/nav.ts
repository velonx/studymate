import {
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  CircleHelp,
  ClipboardCheck,
  Clock,
  LayoutDashboard,
  ListTodo,
  NotebookPen,
  Palette,
  Settings,
  Sparkles,
  Timer,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

/** `mobile` items sit in the phone tab bar (keep it to four); everything else is under More. */
export type NavItem = { to: string; label: string; short?: string; icon: LucideIcon; mobile?: boolean };

export const LEARNING_NAV: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, mobile: true },
  { to: "/planner", label: "Study Planner", short: "Planner", icon: ListTodo, mobile: true },
  { to: "/calendar", label: "Calendar", icon: CalendarDays, mobile: true },
  { to: "/focus", label: "Focus Timer", short: "Focus", icon: Timer },
  { to: "/routine", label: "Daily Routine", icon: Clock },
  { to: "/syllabus", label: "Syllabus", icon: BookOpenCheck },
  { to: "/reviews", label: "Weekly Review", icon: ClipboardCheck },
  { to: "/notes", label: "Notes & Journal", short: "Notes", icon: NotebookPen, mobile: true },
  { to: "/mistakes", label: "Mistake Notebook", icon: TriangleAlert },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/assistant", label: "AI Assistant", icon: Sparkles },
];

export const ACCOUNT_NAV: NavItem[] = [
  { to: "/themes", label: "Theme Studio", icon: Palette },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/support", label: "Support", icon: CircleHelp },
];
