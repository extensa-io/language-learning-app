import { NavLink } from "react-router";
import { cn } from "@/lib/utils";
import type { NavItem } from "./navigation";

interface NavLinksProps {
  items: readonly NavItem[];
  variant: "sidebar" | "tabs";
}

export function NavLinks({ items, variant }: NavLinksProps) {
  return (
    <ul
      className={cn(
        variant === "sidebar" ? "flex flex-col gap-1" : "flex justify-around",
      )}
    >
      {items.map(({ id, label, icon: Icon, path }) => (
        <li key={id} className={cn(variant === "tabs" && "flex-1")}>
          <NavLink
            to={path}
            end={path === "/"}
            className={({ isActive }) =>
              cn(
                "flex min-h-11 items-center rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                variant === "sidebar"
                  ? "gap-3 px-3 py-2"
                  : "flex-col justify-center gap-0.5 px-2 py-1 text-xs",
                isActive
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )
            }
          >
            <Icon aria-hidden="true" className="size-5" />
            {label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}
