import {
  apiErrorConflict,
  apiErrorForbidden,
  apiErrorInternal,
  apiErrorNotFound,
  apiErrorNeedsApiKey,
  apiErrorProviderError,
  apiErrorRateLimited,
  apiErrorUnauthenticated,
  apiErrorValidation,
  meAdmin,
  meLearnerShared,
} from "@parlot/contracts/fixtures";
import type { ApiError, ErrorCode, MeResponse } from "@parlot/contracts";

export type MockUserKey = "learner" | "admin";

/** Every mock account signs in with this password. */
export const mockPassword = "correct-horse-battery";

export const mockAccounts: Readonly<Record<MockUserKey, MeResponse>> = {
  learner: meLearnerShared,
  admin: meAdmin,
};

/** Bodies for `?mock=error:<code>` on the auth endpoints. */
export const mockErrorBodies: Readonly<Record<ErrorCode, ApiError>> = {
  unauthenticated: apiErrorUnauthenticated,
  rate_limited: apiErrorRateLimited,
  forbidden: apiErrorForbidden,
  conflict: apiErrorConflict,
  validation_error: apiErrorValidation,
  needs_api_key: apiErrorNeedsApiKey,
  provider_error: apiErrorProviderError,
  not_found: apiErrorNotFound,
  internal_error: apiErrorInternal,
  budget_exceeded: {
    code: "budget_exceeded",
    message: "This feature is paused until the spending limit resets.",
  },
};

export { apiErrorUnauthenticated, apiErrorValidation };
