import type { UserListResponse, UserSummary } from "../admin.ts";
import type { AiTestResult } from "../ai.ts";
import type { ApiKeyListResponse, ApiKeySummary } from "../apiKeys.ts";
import type { MeResponse, SessionUser } from "../auth.ts";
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

// Phase 1 accounts: one admin and two learners. learnerA uses the shared key,
// learnerB brings an OpenAI key.

export const adminUser = {
  id: "665f1c2ab3d4e5f6a7b8c901",
  email: "admin@parlot.test",
  displayName: "Ada Admin",
  role: "admin",
  status: "active",
  sharedKeyEnabled: false,
} as const satisfies UserSummary;

export const learnerA = {
  id: "665f1c2ab3d4e5f6a7b8c902",
  email: "lea@parlot.test",
  displayName: "Léa Learner",
  role: "learner",
  status: "active",
  sharedKeyEnabled: true,
} as const satisfies UserSummary;

export const learnerB = {
  id: "665f1c2ab3d4e5f6a7b8c903",
  email: "bruno@parlot.test",
  displayName: "Bruno Learner",
  role: "learner",
  status: "active",
  sharedKeyEnabled: false,
} as const satisfies UserSummary;

export const learnerDisabled = {
  ...learnerB,
  status: "disabled",
} as const satisfies UserSummary;

export const userList = {
  users: [adminUser, learnerB, learnerA],
} as const satisfies UserListResponse;

const toSessionUser = ({
  id,
  email,
  displayName,
  role,
}: UserSummary): SessionUser => ({ id, email, displayName, role });

export const meAdmin = {
  user: toSessionUser(adminUser),
  ai: { source: "none" },
} as const satisfies MeResponse;

export const meLearnerShared = {
  user: toSessionUser(learnerA),
  ai: { source: "shared" },
} as const satisfies MeResponse;

export const meLearnerByok = {
  user: toSessionUser(learnerB),
  ai: { source: "byok" },
} as const satisfies MeResponse;

export const apiKeyOpenAi = {
  provider: "openai",
  last4: "x9Qz",
  createdAt: "2026-12-14T09:30:00.000Z",
} as const satisfies ApiKeySummary;

export const apiKeyListLearnerB = {
  keys: [apiKeyOpenAi],
} as const satisfies ApiKeyListResponse;

export const apiKeyListEmpty = {
  keys: [],
} as const satisfies ApiKeyListResponse;

export const aiTestByok = {
  ok: true,
  source: "byok",
  provider: "openai",
  model: "gpt-5-mini",
  latencyMs: 812,
} as const satisfies AiTestResult;

export const aiTestShared = {
  ok: true,
  source: "shared",
  provider: "bedrock",
  model: "amazon.nova-micro-v1:0",
  latencyMs: 640,
} as const satisfies AiTestResult;

export const apiErrorNeedsApiKey = {
  code: "needs_api_key",
  message: "Add an API key in Settings to use AI features.",
} as const satisfies ApiError;

export const apiErrorProviderError = {
  code: "provider_error",
  message: "The AI provider could not complete the request. Try again.",
} as const satisfies ApiError;

export const apiErrorUnauthenticated = {
  code: "unauthenticated",
  message: "Email or password is incorrect.",
} as const satisfies ApiError;

export const apiErrorRateLimited = {
  code: "rate_limited",
  message: "Too many attempts. Wait a minute and try again.",
} as const satisfies ApiError;

export const apiErrorForbidden = {
  code: "forbidden",
  message: "You do not have access to this.",
} as const satisfies ApiError;

export const apiErrorConflict = {
  code: "conflict",
  message: "A user with this email already exists.",
} as const satisfies ApiError;

export const apiErrorValidation = {
  code: "validation_error",
  message: "Check the highlighted fields.",
} as const satisfies ApiError;

// Payloads that must fail validation, for client error-path tests.

export const healthInvalidDbValue: unknown = {
  status: "ok",
  version: "9e5064f",
  db: "maybe",
};

export const healthInvalidMissingVersion: unknown = { status: "ok", db: "ok" };

export const healthInvalidNotJsonObject: unknown = "<html>Bad gateway</html>";

export const userSummaryInvalidRole: unknown = { ...learnerA, role: "owner" };

export const meResponseInvalidAiSource: unknown = {
  user: toSessionUser(learnerA),
  ai: { source: "free" },
};

export const apiKeySummaryInvalidLast4: unknown = {
  ...apiKeyOpenAi,
  last4: "sk-proj-x9Qz",
};

export const aiTestInvalidSourceProvider: unknown = {
  ...aiTestShared,
  provider: "openai",
};
