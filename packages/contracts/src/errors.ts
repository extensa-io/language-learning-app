import { z } from "zod";

export const errorCodeSchema = z.enum([
  "validation_error",
  "not_found",
  "forbidden",
  "unauthenticated",
  "conflict",
  "needs_api_key",
  "budget_exceeded",
  "provider_error",
  "rate_limited",
  "internal_error",
]);

export type ErrorCode = z.infer<typeof errorCodeSchema>;

/** The single mapping from error code to HTTP status. */
export const errorHttpStatus = {
  validation_error: 400,
  unauthenticated: 401,
  budget_exceeded: 402,
  forbidden: 403,
  needs_api_key: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  internal_error: 500,
  provider_error: 502,
} as const satisfies Record<ErrorCode, number>;

/** Message returned for unexpected failures; never includes internal detail. */
export const internalErrorMessage = "Something went wrong.";

/** Body of every API error response. `message` is always safe to show to the user. */
export const apiErrorSchema = z.object({
  code: errorCodeSchema,
  message: z.string().min(1),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
