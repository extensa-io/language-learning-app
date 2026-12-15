import { aiTestResultSchema } from "@parlot/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createGateway,
  gatewayOptionsSchema,
  type GatewayDeps,
} from "./gateway.ts";
import { taskModels } from "./models.ts";
import { pingOutputSchema } from "./prompts/ping.ts";
import type { KeyContext } from "./resolve.ts";
import {
  answerWith,
  errorResponse,
  modelText,
  stubFetch,
} from "./test-support.ts";

const openaiKey = "sk-openai-SECRET-1111111111111111";
const anthropicKey = "sk-ant-SECRET-22222222222222222222";
const bedrock = {
  accessKeyId: "AKIASECRETACCESSKEYID",
  secretAccessKey: "bedrock-SECRET-secret-access-key-3333",
  region: "us-east-1",
};
const secrets = [
  openaiKey,
  anthropicKey,
  bedrock.accessKeyId,
  bedrock.secretAccessKey,
];

const pong = JSON.stringify({ reply: "pong" });

/** A clock that advances 42 ms per reading, so latency is deterministic. */
const steppingClock = () => {
  let t = 1000;
  return () => (t += 42);
};

const gatewayWith = (
  fetch: GatewayDeps["fetch"],
  overrides: Partial<GatewayDeps> = {},
) =>
  createGateway({
    bedrock,
    maxRetries: 0,
    now: steppingClock(),
    ...(fetch ? { fetch } : {}),
    ...overrides,
  });

const openaiOnly: KeyContext = {
  userKeys: { openai: openaiKey },
  sharedKeyEnabled: false,
};
const anthropicOnly: KeyContext = {
  userKeys: { anthropic: anthropicKey },
  sharedKeyEnabled: false,
};
const bothKeys: KeyContext = {
  userKeys: { openai: openaiKey, anthropic: anthropicKey },
  sharedKeyEnabled: true,
};
const sharedOnly: KeyContext = { userKeys: {}, sharedKeyEnabled: true };
const noAccess: KeyContext = { userKeys: {}, sharedKeyEnabled: false };

const expectNoSecrets = (value: unknown) => {
  const text = JSON.stringify(value);
  for (const secret of secrets) expect(text).not.toContain(secret);
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("gateway ping: key resolution", () => {
  it("uses the learner's OpenAI key (byok)", async () => {
    const { fetch, calls } = answerWith(pong);
    const result = await gatewayWith(fetch).ping(openaiOnly);

    expect(result).toEqual({
      ok: true,
      value: {
        source: "byok",
        provider: "openai",
        model: taskModels.ping.openai,
        latencyMs: 42,
        output: { reply: "pong" },
      },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://api.openai.com/v1/responses");
    expect(calls[0]?.headers.get("authorization")).toBe(`Bearer ${openaiKey}`);
  });

  it("prefers OpenAI over Anthropic and the shared key", async () => {
    const { fetch, calls } = answerWith(pong);
    const result = await gatewayWith(fetch).ping(bothKeys);

    expect(result.ok && result.value.provider).toBe("openai");
    expect(calls.map((c) => new URL(c.url).host)).toEqual(["api.openai.com"]);
  });

  it("uses the learner's Anthropic key without an OpenAI key", async () => {
    const { fetch, calls } = answerWith(pong);
    const result = await gatewayWith(fetch).ping(anthropicOnly);

    expect(result.ok && result.value).toMatchObject({
      source: "byok",
      provider: "anthropic",
      model: taskModels.ping.anthropic,
    });
    expect(calls[0]?.url).toBe("https://api.anthropic.com/v1/messages");
    expect(calls[0]?.headers.get("x-api-key")).toBe(anthropicKey);
  });

  it("uses shared Bedrock with IAM-signed requests when enabled", async () => {
    const { fetch, calls } = answerWith(pong);
    const result = await gatewayWith(fetch).ping(sharedOnly);

    expect(result.ok && result.value).toMatchObject({
      source: "shared",
      provider: "bedrock",
      model: taskModels.ping.bedrock,
    });
    const call = calls[0];
    expect(call?.url).toBe(
      `https://bedrock-runtime.us-east-1.amazonaws.com/model/${encodeURIComponent(taskModels.ping.bedrock)}/converse`,
    );
    const authorization = call?.headers.get("authorization") ?? "";
    expect(authorization).toMatch(
      new RegExp(
        `^AWS4-HMAC-SHA256 Credential=${bedrock.accessKeyId}/\\d{8}/us-east-1/bedrock/aws4_request`,
      ),
    );
    expect(authorization).not.toContain(bedrock.secretAccessKey);
    expect(call?.headers.has("x-amz-security-token")).toBe(false);
  });

  it("signs with the session token when one is configured", async () => {
    const { fetch, calls } = answerWith(pong);
    const gateway = gatewayWith(fetch, {
      bedrock: { ...bedrock, sessionToken: "session-token-value" },
    });

    expect((await gateway.ping(sharedOnly)).ok).toBe(true);
    expect(calls[0]?.headers.get("x-amz-security-token")).toBe(
      "session-token-value",
    );
  });

  it("returns needs_api_key without calling any provider", async () => {
    const { fetch, calls } = answerWith(pong);
    const result = await gatewayWith(fetch).ping(noAccess);

    expect(result).toEqual({ ok: false, error: { code: "needs_api_key" } });
    expect(calls).toHaveLength(0);
  });

  it("treats blank keys as missing", async () => {
    const { fetch, calls } = answerWith(pong);
    const result = await gatewayWith(fetch).ping({
      userKeys: { openai: "   " },
      sharedKeyEnabled: false,
    });

    expect(result).toEqual({ ok: false, error: { code: "needs_api_key" } });
    expect(calls).toHaveLength(0);
  });

  it("maps successes onto the AI test contract", async () => {
    for (const context of [openaiOnly, anthropicOnly, sharedOnly]) {
      const { fetch } = answerWith(pong);
      const result = await gatewayWith(fetch).ping(context);
      if (!result.ok) throw new Error("expected success");
      const { source, provider, model, latencyMs } = result.value;
      expect(
        aiTestResultSchema.safeParse({
          ok: true,
          source,
          provider,
          model,
          latencyMs,
        }).success,
      ).toBe(true);
    }
  });
});

describe("gateway ping: output budget", () => {
  it("turns reasoning down where supported and sends Bedrock no Anthropic-only options", async () => {
    const { fetch, calls } = answerWith(pong);
    const gateway = gatewayWith(fetch);
    await gateway.ping(openaiOnly);
    await gateway.ping(anthropicOnly);
    await gateway.ping(sharedOnly);

    const [openai, anthropic, bedrockCall] = calls.map(
      (c) => c.body as Record<string, unknown>,
    );
    expect(openai).toMatchObject({
      reasoning: { effort: "none" },
      max_output_tokens: 1024,
    });
    expect(anthropic).toMatchObject({
      max_tokens: 1024,
      output_config: { effort: "low" },
    });
    expect(bedrockCall).toMatchObject({
      inferenceConfig: { maxTokens: 1024 },
    });
    // Nova rejects `output_config` with 400 ("extraneous key").
    expect(JSON.stringify(bedrockCall)).not.toContain('"effort"');
    expect(JSON.stringify(bedrockCall)).not.toContain("output_config");
  });
});

describe("gateway ping: environment isolation", () => {
  it("ignores provider keys and base URLs in the environment", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-env-should-not-be-used");
    vi.stubEnv("OPENAI_BASE_URL", "https://attacker.example/v1");
    vi.stubEnv("ANTHROPIC_BASE_URL", "https://attacker.example/v1");
    const { fetch, calls } = answerWith(pong);
    const gateway = gatewayWith(fetch);

    await gateway.ping(openaiOnly);
    await gateway.ping(anthropicOnly);

    expect(calls.map((c) => new URL(c.url).host)).toEqual([
      "api.openai.com",
      "api.anthropic.com",
    ]);
    expect(calls[0]?.headers.get("authorization")).toBe(`Bearer ${openaiKey}`);
  });

  it("ignores Bedrock bearer tokens and AWS credentials in the environment", async () => {
    vi.stubEnv("AWS_BEARER_TOKEN_BEDROCK", "env-bearer-token");
    vi.stubEnv("AWS_ACCESS_KEY_ID", "AKIAENVIRONMENTKEY");
    vi.stubEnv("AWS_SESSION_TOKEN", "env-session-token");
    vi.stubEnv("AWS_REGION", "eu-west-1");
    const { fetch, calls } = answerWith(pong);

    expect((await gatewayWith(fetch).ping(sharedOnly)).ok).toBe(true);
    const call = calls[0];
    expect(new URL(call?.url ?? "").host).toBe(
      "bedrock-runtime.us-east-1.amazonaws.com",
    );
    expect(call?.headers.get("authorization")).toMatch(
      new RegExp(`^AWS4-HMAC-SHA256 Credential=${bedrock.accessKeyId}/`),
    );
    expect(call?.headers.has("x-amz-security-token")).toBe(false);
  });
});

describe("gateway ping: provider failures", () => {
  it.each([
    ["the wrong value", JSON.stringify({ reply: "ping" })],
    ["extra fields", JSON.stringify({ reply: "pong", note: "hi" })],
    ["non-JSON text", "pong"],
    ["an empty answer", ""],
  ])(
    "returns invalid_output when the model answers with %s",
    async (_name, text) => {
      for (const [context, provider] of [
        [openaiOnly, "openai"],
        [anthropicOnly, "anthropic"],
        [sharedOnly, "bedrock"],
      ] as const) {
        const { fetch } = answerWith(text);
        const result = await gatewayWith(fetch).ping(context);
        expect(result).toEqual({
          ok: false,
          error: {
            code: "provider_error",
            reason: "invalid_output",
            provider,
            model: taskModels.ping[provider],
          },
        });
      }
    },
  );

  it("reports the provider's HTTP status on a rejected call", async () => {
    const { fetch } = stubFetch(() =>
      Promise.resolve(
        errorResponse(401, {
          error: { message: "Incorrect API key provided" },
        }),
      ),
    );
    const result = await gatewayWith(fetch).ping(openaiOnly);

    expect(result).toEqual({
      ok: false,
      error: {
        code: "provider_error",
        reason: "call_failed",
        provider: "openai",
        model: taskModels.ping.openai,
        status: 401,
      },
    });
  });

  it("returns call_failed on a network error", async () => {
    const { fetch } = stubFetch(() =>
      Promise.reject(new TypeError("fetch failed")),
    );
    const result = await gatewayWith(fetch).ping(sharedOnly);

    expect(result).toEqual({
      ok: false,
      error: {
        code: "provider_error",
        reason: "call_failed",
        provider: "bedrock",
        model: taskModels.ping.bedrock,
      },
    });
  });

  it("returns timeout when the provider does not answer in time", async () => {
    const { fetch } = stubFetch(
      (_call, signal) =>
        new Promise<Response>((_resolve, reject) => {
          signal?.addEventListener("abort", () => {
            reject(signal.reason as Error);
          });
        }),
    );
    const result = await gatewayWith(fetch, { timeoutMs: 20 }).ping(
      anthropicOnly,
    );

    expect(result).toEqual({
      ok: false,
      error: {
        code: "provider_error",
        reason: "timeout",
        provider: "anthropic",
        model: taskModels.ping.anthropic,
      },
    });
  });

  it("keeps the provider status when retries run out", async () => {
    const { fetch, calls } = stubFetch(() =>
      Promise.resolve(errorResponse(503, { error: { message: "overloaded" } })),
    );
    const result = await gatewayWith(fetch, { maxRetries: 1 }).ping(openaiOnly);

    expect(calls).toHaveLength(2);
    expect(result).toEqual({
      ok: false,
      error: {
        code: "provider_error",
        reason: "call_failed",
        provider: "openai",
        model: taskModels.ping.openai,
        status: 503,
      },
    });
  });

  it("retries a failed call up to maxRetries", async () => {
    let attempts = 0;
    const { fetch } = stubFetch(() => {
      attempts += 1;
      return Promise.resolve(
        attempts === 1
          ? errorResponse(503, { error: { message: "overloaded" } })
          : modelText.openai(pong),
      );
    });
    const result = await gatewayWith(fetch, { maxRetries: 1 }).ping(openaiOnly);

    expect(result.ok).toBe(true);
    expect(attempts).toBe(2);
  });
});

describe("gateway ping: secrets never leak", () => {
  it("keeps keys out of results when the provider echoes them", async () => {
    const echo = stubFetch((call) =>
      Promise.resolve(
        errorResponse(401, {
          error: {
            message: `Bad key ${JSON.stringify(call.headers)} ${secrets.join(" ")}`,
          },
        }),
      ),
    );
    const gateway = gatewayWith(echo.fetch);

    for (const context of [openaiOnly, anthropicOnly, sharedOnly]) {
      const result = await gateway.ping(context);
      expect(result.ok).toBe(false);
      expectNoSecrets(result);
    }
  });

  it("keeps keys out of results when the network error names them", async () => {
    const { fetch } = stubFetch(() =>
      Promise.reject(new Error(`connection reset ${secrets.join(" ")}`)),
    );
    const gateway = gatewayWith(fetch);

    for (const context of [openaiOnly, anthropicOnly, sharedOnly]) {
      expectNoSecrets(await gateway.ping(context));
    }
  });

  it("keeps keys and model text out of invalid-output results", async () => {
    const { fetch } = answerWith(`{"reply":"${openaiKey}"}`);
    expectNoSecrets(await gatewayWith(fetch).ping(openaiOnly));
  });

  it("keeps keys out of successful results", async () => {
    const { fetch } = answerWith(pong);
    const gateway = gatewayWith(fetch);
    for (const context of [openaiOnly, anthropicOnly, sharedOnly]) {
      expectNoSecrets(await gateway.ping(context));
    }
  });
});

describe("gateway options", () => {
  it("accepts IAM credentials and applies defaults", () => {
    expect(gatewayOptionsSchema.parse({ bedrock })).toEqual({
      bedrock,
      maxRetries: 1,
      timeoutMs: 20_000,
    });
  });

  it.each([
    ["missing Bedrock credentials", {}],
    ["an empty access key ID", { bedrock: { ...bedrock, accessKeyId: "" } }],
    ["a blank secret", { bedrock: { ...bedrock, secretAccessKey: "  " } }],
    ["a missing region", { bedrock: { ...bedrock, region: undefined } }],
    [
      "a Bedrock API key in place of IAM keys",
      { bedrock: { ...bedrock, apiKey: "k" } },
    ],
    ["negative retries", { bedrock, maxRetries: -1 }],
    ["a zero timeout", { bedrock, timeoutMs: 0 }],
  ])("rejects %s", (_name, input) => {
    expect(gatewayOptionsSchema.safeParse(input).success).toBe(false);
  });

  it("refuses to create a gateway without valid credentials", () => {
    expect(() =>
      createGateway({ bedrock: { ...bedrock, secretAccessKey: "" } }),
    ).toThrow();
  });

  it("rejects an invalid key context before calling a provider", async () => {
    const { fetch, calls } = answerWith(pong);
    const invalid = { userKeys: { openai: 1 }, sharedKeyEnabled: true };

    await expect(
      gatewayWith(fetch).ping(invalid as unknown as KeyContext),
    ).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});

describe("pingOutputSchema", () => {
  it("accepts pong", () => {
    expect(pingOutputSchema.parse({ reply: "pong" })).toEqual({
      reply: "pong",
    });
  });

  it.each([{ reply: "ping" }, { reply: "pong", extra: true }, {}, "pong"])(
    "rejects %j",
    (input) => {
      expect(pingOutputSchema.safeParse(input).success).toBe(false);
    },
  );
});
