import type { Result } from "@parlot/contracts";
import type { ApiClientError } from "@/lib/api";
import { failureCopy } from "./error-copy";

/** Carries a typed API failure through TanStack Query's error channel. */
export class ApiFailure extends Error {
  constructor(readonly failure: ApiClientError) {
    super(failure.message);
  }
}

export function unwrap<T>(result: Result<T, ApiClientError>): T {
  if (!result.ok) throw new ApiFailure(result.error);
  return result.value;
}

export function failureOf(error: unknown): ApiClientError | undefined {
  return error instanceof ApiFailure ? error.failure : undefined;
}

/** What a failed load shows: the shared copy for the failure's code. */
export function loadFailureMessage(
  failure: ApiClientError | undefined,
): string {
  return failureCopy(failure);
}
