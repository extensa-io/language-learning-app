import { describe, expect, it } from "vitest";
import { aiProviderSchema, aiTestPath, aiTestResultSchema } from "./ai.ts";

const byok = {
  ok: true,
  source: "byok",
  provider: "openai",
  model: "gpt-5-mini",
  latencyMs: 812,
};

const shared = {
  ok: true,
  source: "shared",
  provider: "bedrock",
  model: "amazon.nova-micro-v1:0",
  latencyMs: 0,
};

describe("aiProviderSchema", () => {
  it.each(["openai", "anthropic", "bedrock"])("accepts %s", (provider) => {
    expect(aiProviderSchema.parse(provider)).toBe(provider);
  });

  it("rejects an unknown provider", () => {
    expect(aiProviderSchema.safeParse("gemini").success).toBe(false);
  });
});

describe("aiTestResultSchema", () => {
  it.each([byok, { ...byok, provider: "anthropic" }, shared])(
    "accepts %j",
    (input) => {
      expect(aiTestResultSchema.parse(input)).toStrictEqual(input);
    },
  );

  it.each([
    { ...byok, provider: "bedrock" },
    { ...shared, provider: "openai" },
    { ...byok, source: "none" },
    { ...byok, ok: false },
    { ...byok, model: "" },
    { ...byok, latencyMs: -1 },
    { ...byok, latencyMs: 1.5 },
    { ok: true, source: "byok", provider: "openai" },
    { code: "needs_api_key", message: "Add an API key." },
  ])("rejects %j", (input) => {
    expect(aiTestResultSchema.safeParse(input).success).toBe(false);
  });

  it("exposes the route path", () => {
    expect(aiTestPath).toBe("/api/me/ai/test");
  });
});
