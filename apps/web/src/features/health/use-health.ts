import { healthPath, healthResponseSchema } from "@parlot/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";

export const healthQueryKey = ["health"] as const;

/** API health. Failures come back as a `Result` value, never as a thrown error. */
export function useHealth() {
  return useQuery({
    queryKey: healthQueryKey,
    queryFn: ({ signal }) =>
      apiRequest(healthPath, healthResponseSchema, { signal }),
    // Run even when the browser reports offline, so the card shows
    // "unreachable" instead of staying paused in loading.
    networkMode: "always",
    refetchOnReconnect: true,
  });
}
