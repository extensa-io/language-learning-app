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
  /** Overrides the default match (the path or anything beneath it) for items whose pages live elsewhere. */
  isActive?: (pathname: string) => boolean;
}

/** The library and the reader live under a language's learn pages, but belong to Library. */
const libraryPages = /^\/learn\/[^/]+\/(library|read)(\/|$)/;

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
    available: true,
    isActive: (pathname) =>
      (pathname === "/learn" || pathname.startsWith("/learn/")) &&
      !libraryPages.test(pathname),
  },
  {
    id: "library",
    label: "Library",
    icon: Library,
    path: "/library",
    adminOnly: false,
    available: true,
    isActive: (pathname) =>
      pathname === "/library" || libraryPages.test(pathname),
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

/** Whether the item is the current page: its own rule, else its path or anything beneath it. */
export function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (item.isActive) return item.isActive(pathname);
  if (item.path === "/") return pathname === "/";
  return pathname === item.path || pathname.startsWith(`${item.path}/`);
}
