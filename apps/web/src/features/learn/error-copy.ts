import { APP_NAME } from "@/constants";
import type { ApiClientError, ApiClientErrorCode } from "@/lib/api";

/**
 * What a learner reads for each kind of failure, in one place so the tone changes with
 * one edit. Never blames them and never carries server detail.
 */
export const errorCopy = {
  unauthenticated: "Your session ended. Please sign in again.",
  forbidden: "You don't have access to this.",
  not_found: "We couldn't find that.",
  conflict: "That changed somewhere else. Reload the page and try again.",
  needs_api_key:
    "This needs an AI key. Add one in your settings, then try again.",
  budget_exceeded: "The shared AI allowance has run out for now.",
  provider_error:
    "Our AI service isn't answering right now. Please try again in a moment.",
  rate_limited: "That was a lot of requests. Wait a moment and try again.",
  network_error: `We can't reach ${APP_NAME} right now. Check your connection and try again.`,
  invalid_response: "We got an answer we couldn't read. Please try again.",
  validation_error: "Something in that wasn't quite right. Please check it.",
  internal_error: "Something went wrong on our side. Please try again.",
} as const satisfies Record<ApiClientErrorCode, string>;

export const genericFailureCopy = "Something went wrong. Please try again.";

/** How long a retry stays disabled after a rate limit, so it doesn't just hit the limit again. */
export const rateLimitCooldownMs = 5_000;

/**
 * The copy for a failure. A validation error keeps the server's own wording, because
 * it names the field; every other code uses the shared copy above.
 */
export function failureCopy(failure: ApiClientError | undefined): string {
  if (failure === undefined) return genericFailureCopy;
  if (failure.code === "validation_error" && failure.message !== "")
    return failure.message;
  return errorCopy[failure.code];
}
