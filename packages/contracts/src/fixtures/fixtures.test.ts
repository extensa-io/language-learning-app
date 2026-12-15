import { describe, expect, it } from "vitest";
import { userListResponseSchema, userSummarySchema } from "../admin.ts";
import { aiTestResultSchema } from "../ai.ts";
import { apiKeyListResponseSchema, apiKeySummarySchema } from "../apiKeys.ts";
import { meResponseSchema } from "../auth.ts";
import { apiErrorSchema, internalErrorMessage } from "../errors.ts";
import { healthResponseSchema } from "../health.ts";
import { lemmatizerHealthResponseSchema } from "../lemmatizer.ts";
import {
  adminUser,
  aiTestByok,
  aiTestInvalidSourceProvider,
  aiTestShared,
  apiErrorConflict,
  apiErrorForbidden,
  apiErrorInternal,
  apiErrorNeedsApiKey,
  apiErrorNotFound,
  apiErrorProviderError,
  apiErrorRateLimited,
  apiErrorUnauthenticated,
  apiErrorValidation,
  apiKeyListEmpty,
  apiKeyListLearnerB,
  apiKeyOpenAi,
  apiKeySummaryInvalidLast4,
  healthDbDown,
  healthInvalidDbValue,
  healthInvalidMissingVersion,
  healthInvalidNotJsonObject,
  healthOk,
  learnerA,
  learnerB,
  learnerDisabled,
  lemmatizerHealthOk,
  meAdmin,
  meLearnerByok,
  meLearnerShared,
  meResponseInvalidAiSource,
  userList,
  userSummaryInvalidRole,
} from "./index.ts";

describe("valid fixtures", () => {
  it.each([
    ["healthOk", healthResponseSchema, healthOk],
    ["healthDbDown", healthResponseSchema, healthDbDown],
    ["lemmatizerHealthOk", lemmatizerHealthResponseSchema, lemmatizerHealthOk],
    ["apiErrorNotFound", apiErrorSchema, apiErrorNotFound],
    ["apiErrorInternal", apiErrorSchema, apiErrorInternal],
    ["apiErrorNeedsApiKey", apiErrorSchema, apiErrorNeedsApiKey],
    ["apiErrorProviderError", apiErrorSchema, apiErrorProviderError],
    ["apiErrorUnauthenticated", apiErrorSchema, apiErrorUnauthenticated],
    ["apiErrorRateLimited", apiErrorSchema, apiErrorRateLimited],
    ["apiErrorForbidden", apiErrorSchema, apiErrorForbidden],
    ["apiErrorConflict", apiErrorSchema, apiErrorConflict],
    ["apiErrorValidation", apiErrorSchema, apiErrorValidation],
    ["adminUser", userSummarySchema, adminUser],
    ["learnerA", userSummarySchema, learnerA],
    ["learnerB", userSummarySchema, learnerB],
    ["learnerDisabled", userSummarySchema, learnerDisabled],
    ["userList", userListResponseSchema, userList],
    ["meAdmin", meResponseSchema, meAdmin],
    ["meLearnerShared", meResponseSchema, meLearnerShared],
    ["meLearnerByok", meResponseSchema, meLearnerByok],
    ["apiKeyOpenAi", apiKeySummarySchema, apiKeyOpenAi],
    ["apiKeyListLearnerB", apiKeyListResponseSchema, apiKeyListLearnerB],
    ["apiKeyListEmpty", apiKeyListResponseSchema, apiKeyListEmpty],
    ["aiTestByok", aiTestResultSchema, aiTestByok],
    ["aiTestShared", aiTestResultSchema, aiTestShared],
  ] as const)("%s parses unchanged", (_name, schema, fixture) => {
    expect(schema.parse(fixture)).toStrictEqual(fixture);
  });

  it("uses the fixed internal error message", () => {
    expect(apiErrorInternal.message).toBe(internalErrorMessage);
  });

  it("gives the two learners distinct ids and emails", () => {
    expect(learnerA.id).not.toBe(learnerB.id);
    expect(learnerA.email).not.toBe(learnerB.email);
  });
});

describe("invalid fixtures", () => {
  it.each([
    ["healthInvalidDbValue", healthInvalidDbValue],
    ["healthInvalidMissingVersion", healthInvalidMissingVersion],
    ["healthInvalidNotJsonObject", healthInvalidNotJsonObject],
  ] as const)("%s fails the health schema", (_name, fixture) => {
    expect(healthResponseSchema.safeParse(fixture).success).toBe(false);
  });

  it.each([
    ["userSummaryInvalidRole", userSummarySchema, userSummaryInvalidRole],
    ["meResponseInvalidAiSource", meResponseSchema, meResponseInvalidAiSource],
    [
      "apiKeySummaryInvalidLast4",
      apiKeySummarySchema,
      apiKeySummaryInvalidLast4,
    ],
    [
      "aiTestInvalidSourceProvider",
      aiTestResultSchema,
      aiTestInvalidSourceProvider,
    ],
  ] as const)("%s fails its schema", (_name, schema, fixture) => {
    expect(schema.safeParse(fixture).success).toBe(false);
  });
});
