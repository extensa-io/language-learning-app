import { describe, expect, it } from "vitest";
import {
  apiErrorSchema,
  errorCodeSchema,
  errorHttpStatus,
  internalErrorMessage,
} from "./errors.ts";

describe("errorCodeSchema", () => {
  it("accepts every agreed code", () => {
    for (const code of errorCodeSchema.options) {
      expect(errorCodeSchema.safeParse(code).success).toBe(true);
    }
  });

  it.each(["", "NOT_FOUND", "unknown", 404, null, undefined])(
    "rejects %j",
    (input) => {
      expect(errorCodeSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe("errorHttpStatus", () => {
  it("maps each code to the agreed status", () => {
    expect(errorHttpStatus).toStrictEqual({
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
    });
  });

  it("covers exactly the codes in the enum", () => {
    expect(Object.keys(errorHttpStatus).sort()).toStrictEqual(
      [...errorCodeSchema.options].sort(),
    );
  });
});

describe("apiErrorSchema", () => {
  it("accepts a code with a user-safe message", () => {
    expect(
      apiErrorSchema.parse({ code: "not_found", message: "Not found." }),
    ).toStrictEqual({
      code: "not_found",
      message: "Not found.",
    });
  });

  it("strips fields outside the contract, such as internal causes", () => {
    const parsed = apiErrorSchema.parse({
      code: "internal_error",
      message: internalErrorMessage,
      cause: "MongoServerError: auth failed",
    });
    expect(parsed).toStrictEqual({
      code: "internal_error",
      message: internalErrorMessage,
    });
  });

  it.each([
    { message: "Missing code." },
    { code: "not_found" },
    { code: "not_found", message: "" },
    { code: "teapot", message: "Unknown code." },
    { code: "not_found", message: 42 },
    null,
    "not_found",
  ])("rejects %j", (input) => {
    expect(apiErrorSchema.safeParse(input).success).toBe(false);
  });
});
