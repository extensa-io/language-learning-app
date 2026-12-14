import {
  apiErrorConflict,
  apiErrorForbidden,
  apiErrorNeedsApiKey,
  apiErrorProviderError,
  apiErrorRateLimited,
  apiErrorUnauthenticated,
  apiErrorValidation,
  meAdmin,
  meLearnerShared,
} from "@parlot/contracts/fixtures";
import type { ApiError, MeResponse } from "@parlot/contracts";

export type MockUserKey = "learner" | "admin";

/** Every mock account signs in with this password. */
export const mockPassword = "correct-horse-battery";

export const mockAccounts: Readonly<Record<MockUserKey, MeResponse>> = {
  learner: meLearnerShared,
  admin: meAdmin,
};

/** Bodies for `?mock=error:<code>` on the auth endpoints. */
export const mockErrorBodies: Readonly<Record<string, ApiError>> = {
  unauthenticated: apiErrorUnauthenticated,
  rate_limited: apiErrorRateLimited,
  forbidden: apiErrorForbidden,
  conflict: apiErrorConflict,
  validation_error: apiErrorValidation,
  needs_api_key: apiErrorNeedsApiKey,
  provider_error: apiErrorProviderError,
};

export { apiErrorUnauthenticated, apiErrorValidation };
