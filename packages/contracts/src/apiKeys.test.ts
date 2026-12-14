import { describe, expect, it } from "vitest";
import {
  apiKeyListResponseSchema,
  apiKeyParamsSchema,
  apiKeyPath,
  apiKeyProviderSchema,
  apiKeyPutSchema,
  apiKeyRoute,
  apiKeysPath,
  apiKeySummarySchema,
} from "./apiKeys.ts";

const key = `sk-test-${"a".repeat(24)}`;
const summary = {
  provider: "anthropic",
  last4: "aaaa",
  createdAt: "2026-12-14T09:30:00.000Z",
};

describe("apiKeyProviderSchema", () => {
  it.each(["openai", "anthropic"])("accepts %s", (provider) => {
    expect(apiKeyProviderSchema.parse(provider)).toBe(provider);
  });

  it.each(["bedrock", "OpenAI", "", null])("rejects %j", (input) => {
    expect(apiKeyProviderSchema.safeParse(input).success).toBe(false);
  });
});

describe("apiKeyPutSchema", () => {
  it("accepts a key and trims surrounding whitespace", () => {
    expect(apiKeyPutSchema.parse({ key: `  ${key}\n` })).toStrictEqual({ key });
  });

  it.each([
    {},
    { key: "" },
    { key: "short" },
    { key: "x".repeat(513) },
    { key: "sk-test with spaces inside it" },
    { key: 1234 },
  ])("rejects %j", (input) => {
    expect(apiKeyPutSchema.safeParse(input).success).toBe(false);
  });
});

describe("apiKeySummarySchema", () => {
  it("accepts a summary", () => {
    expect(apiKeySummarySchema.parse(summary)).toStrictEqual(summary);
  });

  it("never passes the full key through", () => {
    expect(
      apiKeySummarySchema.parse({ ...summary, key, encryptedKey: "..." }),
    ).toStrictEqual(summary);
  });

  it.each([
    { ...summary, last4: "aaa" },
    { ...summary, last4: key },
    { ...summary, provider: "bedrock" },
    { ...summary, createdAt: "yesterday" },
    { ...summary, createdAt: "2026-12-14" },
    { provider: "openai", last4: "aaaa" },
  ])("rejects %j", (input) => {
    expect(apiKeySummarySchema.safeParse(input).success).toBe(false);
  });
});

describe("apiKeyListResponseSchema", () => {
  it("accepts an empty and a populated list", () => {
    expect(apiKeyListResponseSchema.parse({ keys: [] })).toStrictEqual({
      keys: [],
    });
    expect(apiKeyListResponseSchema.parse({ keys: [summary] })).toStrictEqual({
      keys: [summary],
    });
  });

  it.each([{}, { keys: [{ ...summary, last4: "" }] }])(
    "rejects %j",
    (input) => {
      expect(apiKeyListResponseSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe("apiKeyParamsSchema", () => {
  it("accepts a known provider", () => {
    expect(apiKeyParamsSchema.parse({ provider: "openai" })).toStrictEqual({
      provider: "openai",
    });
  });

  it.each([{ provider: "bedrock" }, { provider: "../me" }, {}])(
    "rejects %j",
    (input) => {
      expect(apiKeyParamsSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe("route paths", () => {
  it("exposes the api key routes", () => {
    expect(apiKeysPath).toBe("/api/me/api-keys");
    expect(apiKeyRoute).toBe("/api/me/api-keys/:provider");
    expect(apiKeyPath("anthropic")).toBe("/api/me/api-keys/anthropic");
  });
});
