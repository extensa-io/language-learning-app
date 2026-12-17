import { useEffect, useState } from "react";
import type { ApiClientError } from "@/lib/api";
import { rateLimitCooldownMs } from "./error-copy";

/** True for a few seconds after each rate-limited failure, so a retry button waits. */
export function useRetryCooldown(failure: ApiClientError | undefined): boolean {
  const limited = failure?.code === "rate_limited";
  /** The failure whose wait is over; a new failure object starts a new wait. */
  const [waited, setWaited] = useState<ApiClientError>();
  useEffect(() => {
    if (!limited) return;
    const timer = setTimeout(() => {
      setWaited(failure);
    }, rateLimitCooldownMs);
    return () => {
      clearTimeout(timer);
    };
  }, [failure, limited]);
  return limited && waited !== failure;
}
