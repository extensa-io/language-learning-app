import { describe, expect, it } from "vitest";
import { apiErrorSchema, internalErrorMessage } from "../errors.ts";
import { healthResponseSchema } from "../health.ts";
import { lemmatizerHealthResponseSchema } from "../lemmatizer.ts";
import {
  apiErrorInternal,
  apiErrorNotFound,
  healthDbDown,
  healthInvalidDbValue,
  healthInvalidMissingVersion,
  healthInvalidNotJsonObject,
  healthOk,
  lemmatizerHealthOk,
} from "./index.ts";

describe("valid fixtures", () => {
  it.each([
    ["healthOk", healthResponseSchema, healthOk],
    ["healthDbDown", healthResponseSchema, healthDbDown],
    ["lemmatizerHealthOk", lemmatizerHealthResponseSchema, lemmatizerHealthOk],
    ["apiErrorNotFound", apiErrorSchema, apiErrorNotFound],
    ["apiErrorInternal", apiErrorSchema, apiErrorInternal],
  ] as const)("%s parses unchanged", (_name, schema, fixture) => {
    expect(schema.parse(fixture)).toStrictEqual(fixture);
  });

  it("uses the fixed internal error message", () => {
    expect(apiErrorInternal.message).toBe(internalErrorMessage);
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
});
