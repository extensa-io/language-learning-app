import { Navigate } from "react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { readActiveLanguage, resolveActiveLanguage } from "./active-language";
import { LoadError } from "./load-error";
import { useEnrollments } from "./use-enrollments";

/** `/learn`: sends the learner to their active language, or Home to choose one. */
export function LearnRedirect() {
  const { enrollments, isLoading, error, retry } = useEnrollments();
  if (isLoading)
    return <Skeleton role="status" aria-label="Loading" className="h-32" />;
  if (enrollments === undefined)
    return <LoadError error={error} retry={retry} />;
  const active = resolveActiveLanguage(enrollments, readActiveLanguage());
  return (
    <Navigate to={active === null ? "/" : `/learn/${active}/review`} replace />
  );
}
