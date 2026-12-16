import { Navigate } from "react-router";
import { Skeleton } from "@/components/ui/skeleton";
import {
  readActiveLanguage,
  resolveActiveLanguage,
} from "@/features/learn/active-language";
import { LoadError } from "@/features/learn/load-error";
import { useEnrollments } from "@/features/learn/use-enrollments";

/** `/library`: the navigation's entry, which opens the active language's library. */
export function LibraryRedirect() {
  const { enrollments, isLoading, error, retry } = useEnrollments();
  if (isLoading)
    return <Skeleton role="status" aria-label="Loading" className="h-32" />;
  if (enrollments === undefined)
    return <LoadError error={error} retry={retry} />;
  const active = resolveActiveLanguage(enrollments, readActiveLanguage());
  return (
    <Navigate to={active === null ? "/" : `/learn/${active}/library`} replace />
  );
}
