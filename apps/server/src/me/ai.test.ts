import type { FastifyInstance } from "fastify";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import {
  aiTestPath,
  aiTestResultSchema,
  apiErrorSchema,
  apiKeysPath,
  sessionCookieName,
} from "@parlot/contracts";
import { taskModels } from "@parlot/ai";
import { aiRequestsPerMinute, rateLimitedMessage } from "../lib/rate-limits.ts";
import { captureLogs } from "../test-support.ts";
import { needsApiKeyMessage, providerErrorMessage } from "./ai.ts";
import {
  appOrigin,
  bedrock,
  createKeysTestContext,
  errorAnswer,
  pong,
  providerAnswer,
} from "./test-context.ts";

const ctx = createKeysTestContext("me_ai");

const openaiKey = "sk-proj-OPENAI-plaintext-0000wxyz";
const anthropicKey = "sk-ant-ANTHROPIC-plaintext-001234";

beforeAll(async () => {
  await ctx.setUp();
});

beforeEach(() => {
  ctx.provider.calls.splice(0);
  ctx.provider.answerWith((url) => providerAnswer(url, pong));
});

afterEach(async () => {
  await ctx.closeApps();
});

afterAll(async () => {
  await ctx.tearDown();
});

const aiTest = (app: FastifyInstance, token: string, origin = appOrigin) =>
  app.inject({
    method: "POST",
    url: aiTestPath,
    headers: { origin },
    cookies: { [sessionCookieName]: token },
  });

const storeKey = (
  app: FastifyInstance,
  token: string,
  provider: "openai" | "anthropic",
  key: string,
) =>
  app.inject({
    method: "PUT",
    url: `${apiKeysPath}/${provider}`,
    headers: { origin: appOrigin },
    cookies: { [sessionCookieName]: token },
    payload: { key },
  });

describe(`POST ${aiTestPath}`, () => {
  it("uses the learner's own OpenAI key, decrypted for the call", async () => {
    await ctx.createUser("byok-openai@parlot.test", { sharedKeyEnabled: true });
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "byok-openai@parlot.test");
    await storeKey(app, token, "openai", openaiKey);
    await storeKey(app, token, "anthropic", anthropicKey);

    const response = await aiTest(app, token);

    expect(response.statusCode).toBe(200);
    expect(aiTestResultSchema.parse(response.json())).toMatchObject({
      ok: true,
      source: "byok",
      provider: "openai",
      model: taskModels.ping.openai,
    });
    expect(ctx.provider.calls).toHaveLength(1);
    expect(ctx.provider.calls[0]?.headers.get("authorization")).toBe(
      `Bearer ${openaiKey}`,
    );
    expect(response.body).not.toContain(openaiKey);
  });

  it("uses the learner's Anthropic key when there is no OpenAI key", async () => {
    await ctx.createUser("byok-anthropic@parlot.test");
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "byok-anthropic@parlot.test");
    await storeKey(app, token, "anthropic", anthropicKey);

    const response = await aiTest(app, token);

    expect(aiTestResultSchema.parse(response.json())).toMatchObject({
      source: "byok",
      provider: "anthropic",
      model: taskModels.ping.anthropic,
    });
    expect(ctx.provider.calls[0]?.headers.get("x-api-key")).toBe(anthropicKey);
  });

  it("uses the shared Bedrock account when the admin enabled it", async () => {
    await ctx.createUser("shared@parlot.test", { sharedKeyEnabled: true });
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "shared@parlot.test");

    const response = await aiTest(app, token);

    expect(response.statusCode).toBe(200);
    expect(aiTestResultSchema.parse(response.json())).toMatchObject({
      source: "shared",
      provider: "bedrock",
      model: taskModels.ping.bedrock,
    });
    expect(ctx.provider.calls[0]?.headers.get("authorization")).toMatch(
      new RegExp(`^AWS4-HMAC-SHA256 Credential=${bedrock.accessKeyId}/`),
    );
  });

  it("returns 403 needs_api_key without calling a provider", async () => {
    await ctx.createUser("nokey@parlot.test");
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "nokey@parlot.test");

    const response = await aiTest(app, token);

    expect(response.statusCode).toBe(403);
    expect(apiErrorSchema.parse(response.json())).toStrictEqual({
      code: "needs_api_key",
      message: needsApiKeyMessage,
    });
    expect(ctx.provider.calls).toHaveLength(0);
  });

  it.each([
    ["rejects the key", () => errorAnswer(401)],
    ["fails", () => errorAnswer(500)],
    [
      "returns invalid output",
      (url: string) => providerAnswer(url, '{"reply":"ping"}'),
    ],
  ])(
    "returns 502 provider_error when the provider %s, without details or the key",
    async (name, answer) => {
      const email = `provider-${name.replaceAll(" ", "-")}@parlot.test`;
      await ctx.createUser(email);
      const logs = captureLogs();
      const app = ctx.makeApp(logs);
      const token = await ctx.sessionCookie(app, email);
      await storeKey(app, token, "openai", openaiKey);
      ctx.provider.answerWith(answer);

      const response = await aiTest(app, token);

      expect(response.statusCode).toBe(502);
      expect(apiErrorSchema.parse(response.json())).toStrictEqual({
        code: "provider_error",
        message: providerErrorMessage,
      });
      expect(response.body).not.toContain("provider said no");
      expect(logs.text()).not.toContain(openaiKey);
    },
  );

  it("requires a session and a same-origin request", async () => {
    await ctx.createUser("ai-guard@parlot.test", { sharedKeyEnabled: true });
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "ai-guard@parlot.test");

    const anonymous = await app.inject({
      method: "POST",
      url: aiTestPath,
      headers: { origin: appOrigin },
    });
    expect(anonymous.statusCode).toBe(401);
    expect((await aiTest(app, token, "https://evil.example")).statusCode).toBe(
      403,
    );
    expect(ctx.provider.calls).toHaveLength(0);
  });

  it("never uses another user's key", async () => {
    await ctx.createUser("owner@parlot.test");
    await ctx.createUser("other@parlot.test");
    const app = ctx.makeApp();
    const owner = await ctx.sessionCookie(app, "owner@parlot.test");
    const other = await ctx.sessionCookie(app, "other@parlot.test");
    await storeKey(app, owner, "openai", openaiKey);

    const response = await aiTest(app, other);

    expect(response.statusCode).toBe(403);
    expect(apiErrorSchema.parse(response.json()).code).toBe("needs_api_key");
    expect(ctx.provider.calls).toHaveLength(0);
  });
});

describe(`POST ${aiTestPath} rate limit`, () => {
  it(`allows ${String(aiRequestsPerMinute)} tests a minute per user, then answers 429`, async () => {
    await ctx.createUser("ai-limit@parlot.test", { sharedKeyEnabled: true });
    await ctx.createUser("ai-limit-other@parlot.test", {
      sharedKeyEnabled: true,
    });
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "ai-limit@parlot.test");
    const other = await ctx.sessionCookie(app, "ai-limit-other@parlot.test");

    for (let i = 0; i < aiRequestsPerMinute; i += 1)
      expect((await aiTest(app, token)).statusCode).toBe(200);
    const limited = await aiTest(app, token);

    expect(limited.statusCode).toBe(429);
    expect(apiErrorSchema.parse(limited.json())).toStrictEqual({
      code: "rate_limited",
      message: rateLimitedMessage,
    });
    // The limited request never reaches the provider.
    expect(ctx.provider.calls).toHaveLength(aiRequestsPerMinute);
    // Another user still has their own allowance.
    expect((await aiTest(app, other)).statusCode).toBe(200);
  });
});
