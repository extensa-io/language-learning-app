import { Outlet } from "react-router";
import { useMe } from "@/features/auth/use-me";
import { APP_NAME } from "@/constants";
import { LG_QUERY, useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./account-menu";
import { NavLinks } from "./nav-links";
import { navigation, visibleNavItems } from "./navigation";

export const MAIN_ID = "main";

/** Frame for app screens: bottom tab bar and top bar below lg, left sidebar from lg. */
export function AppLayout() {
  const isDesktop = useMediaQuery(LG_QUERY);
  const { state } = useMe();
  const role = state.kind === "signed-in" ? state.me.user.role : null;
  const items = visibleNavItems(navigation, role);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <a
        href={`#${MAIN_ID}`}
        onClick={(event) => {
          event.preventDefault();
          document.getElementById(MAIN_ID)?.focus();
        }}
        className="sr-only z-50 rounded-md bg-background px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:ring-[3px] focus:ring-ring/50"
      >
        Skip to content
      </a>
      {isDesktop ? (
        <aside className="fixed inset-y-0 left-0 flex w-60 flex-col border-r bg-card px-3 py-4">
          <p className="px-3 text-xl font-semibold">{APP_NAME}</p>
          <div data-slot="language-switcher" className="px-3" />
          <nav aria-label="Main" className="mt-6 flex-1">
            <NavLinks items={items} variant="sidebar" />
          </nav>
          <div className="border-t pt-3">
            <AccountMenu align="start" />
          </div>
        </aside>
      ) : (
        <header className="sticky top-0 z-10 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between border-b bg-background/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur">
          <p className="text-lg font-semibold">{APP_NAME}</p>
          <div className="flex items-center gap-2">
            <div data-slot="language-switcher" />
            <AccountMenu align="end" />
          </div>
        </header>
      )}
      <main
        id={MAIN_ID}
        tabIndex={-1}
        className={cn(
          "outline-none",
          isDesktop ? "pl-60" : "pb-[calc(4rem+env(safe-area-inset-bottom))]",
        )}
      >
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </div>
      </main>
      {!isDesktop && (
        <nav
          aria-label="Tabs"
          className="fixed inset-x-0 bottom-0 z-10 border-t bg-background pb-[env(safe-area-inset-bottom)]"
        >
          <NavLinks items={items} variant="tabs" />
        </nav>
      )}
    </div>
  );
}
