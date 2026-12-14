import type { ApiError } from "../errors.ts";
import type { HealthResponse } from "../health.ts";
import type { LemmatizerHealthResponse } from "../lemmatizer.ts";

// Valid payloads, typed against the contracts and verified by fixtures.test.ts.

export const healthOk = {
  status: "ok",
  version: "9e5064f",
  db: "ok",
} as const satisfies HealthResponse;

export const healthDbDown = {
  status: "ok",
  version: "9e5064f",
  db: "down",
} as const satisfies HealthResponse;

export const lemmatizerHealthOk = {
  status: "ok",
} as const satisfies LemmatizerHealthResponse;

export const apiErrorNotFound = {
  code: "not_found",
  message: "Not found.",
} as const satisfies ApiError;

export const apiErrorInternal = {
  code: "internal_error",
  message: "Something went wrong.",
} as const satisfies ApiError;

// Payloads that must fail validation, for client error-path tests.

export const healthInvalidDbValue: unknown = {
  status: "ok",
  version: "9e5064f",
  db: "maybe",
};

export const healthInvalidMissingVersion: unknown = { status: "ok", db: "ok" };

export const healthInvalidNotJsonObject: unknown = "<html>Bad gateway</html>";
