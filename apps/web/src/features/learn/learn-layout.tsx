import { languageParamsSchema } from "@parlot/contracts";
import { useEffect } from "react";
import { NavLink, Outlet, useParams } from "react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { NotFoundPage } from "@/routes/not-found";
import { storeActiveLanguage } from "./active-language";
import type { LearnContext } from "./learn-context";
import { LanguageSwitcher } from "./language-switcher";
import { LoadError } from "./load-error";
import { useEnrollments, useLanguages } from "./use-enrollments";

const tabs = [
  { to: "review", label: "Review" },
  { to: "progress", label: "Progress" },
] as const;

/**
 * Guards every `/learn/:lang/*` route: a malformed code or a language the learner is
 * not enrolled in shows not-found. Remembers the language as the active one.
 */
export function LearnLayout() {
  const params = languageParamsSchema.safeParse(useParams());
  const language = params.success ? params.data.lang : null;
  const { enrollments, isLoading, error, retry } = useEnrollments();
  const { languages } = useLanguages();

  useEffect(() => {
    if (language !== null && enrollments?.some((e) => e.language === language))
      storeActiveLanguage(language);
  }, [language, enrollments]);

  if (language === null) return <NotFoundPage />;
  if (isLoading)
    return (
      <div role="status" aria-label="Loading" className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  if (enrollments === undefined)
    return <LoadError error={error} retry={retry} />;
  if (!enrollments.some((e) => e.language === language))
    return <NotFoundPage />;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <LanguageSwitcher
          active={language}
          enrollments={enrollments}
          languages={languages}
        />
        <nav aria-label="Learning sections">
          <ul className="flex gap-1">
            {tabs.map(({ to, label }) => (
              <li key={to}>
                <NavLink
                  to={`/learn/${language}/${to}`}
                  className={({ isActive }) =>
                    cn(
                      "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      isActive
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground",
                    )
                  }
                >
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <Outlet context={{ language } satisfies LearnContext} />
    </div>
  );
}
