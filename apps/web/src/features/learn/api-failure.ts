import type { Result } from "@parlot/contracts";
import type { ApiClientError } from "@/lib/api";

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

/** What a failed load shows: rate limits get their own wording, the rest use the server-safe message. */
export function loadFailureMessage(
  failure: ApiClientError | undefined,
): string {
  if (failure?.code === "rate_limited")
    return "That was a lot of requests. Wait a moment and try again.";
  return failure?.message ?? "Something went wrong. Please try again.";
}
