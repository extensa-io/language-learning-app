import { describe, expect, it } from "vitest";
import {
  keyContextSchema,
  resolveCredential,
  type KeyContext,
} from "./resolve.ts";

const openaiKey = "sk-openai-0000000000000000000000";
const anthropicKey = "sk-ant-0000000000000000000000000";

describe("resolveCredential", () => {
  it.each<[string, KeyContext, ReturnType<typeof resolveCredential>]>([
    [
      "uses the OpenAI key first",
      {
        userKeys: { openai: openaiKey, anthropic: anthropicKey },
        sharedKeyEnabled: true,
      },
      { source: "byok", provider: "openai", apiKey: openaiKey },
    ],
    [
      "uses the Anthropic key without an OpenAI key",
      { userKeys: { anthropic: anthropicKey }, sharedKeyEnabled: true },
      { source: "byok", provider: "anthropic", apiKey: anthropicKey },
    ],
    [
      "prefers the user's key over the shared key",
      { userKeys: { openai: openaiKey }, sharedKeyEnabled: true },
      { source: "byok", provider: "openai", apiKey: openaiKey },
    ],
    [
      "falls back to the shared Bedrock key when enabled",
      { userKeys: {}, sharedKeyEnabled: true },
      { source: "shared", provider: "bedrock" },
    ],
    [
      "needs a key when shared access is disabled and there is no key",
      { userKeys: {}, sharedKeyEnabled: false },
      null,
    ],
    [
      "treats blank keys as absent",
      { userKeys: { openai: "  ", anthropic: "" }, sharedKeyEnabled: false },
      null,
    ],
  ])("%s", (_name, context, expected) => {
    expect(resolveCredential(context)).toEqual(expected);
  });
});

describe("keyContextSchema", () => {
  it("accepts user keys and the shared-key flag", () => {
    const context = {
      userKeys: { openai: openaiKey },
      sharedKeyEnabled: false,
    };
    expect(keyContextSchema.parse(context)).toEqual(context);
  });

  it.each([
    ["a missing flag", { userKeys: {} }],
    ["a non-boolean flag", { userKeys: {}, sharedKeyEnabled: "yes" }],
    [
      "an unknown provider key",
      { userKeys: { bedrock: "k" }, sharedKeyEnabled: true },
    ],
    ["a non-string key", { userKeys: { openai: 42 }, sharedKeyEnabled: true }],
  ])("rejects %s", (_name, input) => {
    expect(keyContextSchema.safeParse(input).success).toBe(false);
  });
});
