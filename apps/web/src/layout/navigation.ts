import {
  BookOpen,
  GraduationCap,
  House,
  Library,
  Settings,
  Shield,
  type LucideIcon,
} from "lucide-react";

export type Role = "admin" | "learner";

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  path: string;
  adminOnly: boolean;
  /** Unavailable items are not rendered; a screen's ticket flips its own flag when it ships. */
  available: boolean;
}

export const navigation: readonly NavItem[] = [
  {
    id: "home",
    label: "Home",
    icon: House,
    path: "/",
    adminOnly: false,
    available: true,
  },
  {
    id: "learn",
    label: "Learn",
    icon: GraduationCap,
    path: "/learn",
    adminOnly: false,
    available: false,
  },
  {
    id: "library",
    label: "Library",
    icon: Library,
    path: "/library",
    adminOnly: false,
    available: false,
  },
  {
    id: "reviews",
    label: "Reviews",
    icon: BookOpen,
    path: "/reviews",
    adminOnly: false,
    available: false,
  },
  {
    id: "settings",
    label: "Settings",
    icon: Settings,
    path: "/settings",
    adminOnly: false,
    available: true,
  },
  {
    id: "admin",
    label: "Admin",
    icon: Shield,
    path: "/admin/users",
    adminOnly: true,
    available: true,
  },
];

/** Items to render for a viewer; there are no signed-in users yet, so role is null. */
export function visibleNavItems(
  items: readonly NavItem[],
  role: Role | null,
): NavItem[] {
  return items.filter(
    (item) => item.available && (!item.adminOnly || role === "admin"),
  );
}
