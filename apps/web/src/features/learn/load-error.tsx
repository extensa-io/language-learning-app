import type { ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { loadFailureMessage } from "./api-failure";
import { useRetryCooldown } from "./use-retry-cooldown";

/** A failed load with a retry, used by every learn screen. */
export function LoadError({
  error,
  retry,
  title = "We couldn't load this",
}: {
  error: ApiClientError | undefined;
  retry: () => void;
  title?: string;
}) {
  const cooling = useRetryCooldown(error);
  return (
    <div role="alert" className="space-y-3 rounded-xl border p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-muted-foreground">{loadFailureMessage(error)}</p>
      <Button variant="outline" onClick={retry} disabled={cooling}>
        Try again
      </Button>
    </div>
  );
}
