import type { HealthResponse, Result } from "@parlot/contracts";
import type { ApiClientError } from "@/lib/api";

export type HealthState =
  | { readonly kind: "loading" }
  | { readonly kind: "ok"; readonly version: string }
  | { readonly kind: "db-down"; readonly version: string }
  | { readonly kind: "unreachable" }
  | { readonly kind: "invalid-response" };

/** Maps the health query result to the card state. */
export function toHealthState(
  result: Result<HealthResponse, ApiClientError> | undefined,
): HealthState {
  if (result === undefined) return { kind: "loading" };
  if (result.ok)
    return result.value.db === "ok"
      ? { kind: "ok", version: result.value.version }
      : { kind: "db-down", version: result.value.version };
  return result.error.code === "invalid_response"
    ? { kind: "invalid-response" }
    : { kind: "unreachable" };
}
