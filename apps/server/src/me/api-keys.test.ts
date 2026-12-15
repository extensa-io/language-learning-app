import type { FastifyInstance } from "fastify";
import { Binary } from "mongodb";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  apiErrorSchema,
  apiKeyListResponseSchema,
  apiKeyPath,
  apiKeysPath,
  apiKeySummarySchema,
  mePath,
  meResponseSchema,
  sessionCookieName,
} from "@parlot/contracts";
import { apiKeysCollection } from "@parlot/db";
import { captureLogs } from "../test-support.ts";
import { appOrigin, createKeysTestContext } from "./test-context.ts";

const ctx = createKeysTestContext("me_apikeys");

const openaiKey = "sk-proj-OPENAI-plaintext-0000wxyz";
const anthropicKey = "sk-ant-ANTHROPIC-plaintext-001234";

beforeAll(async () => {
  await ctx.setUp();
});

afterEach(async () => {
  await ctx.closeApps();
});

afterAll(async () => {
  await ctx.tearDown();
});

const put = (
  app: FastifyInstance,
  token: string,
  provider: string,
  payload: unknown,
  origin: string = appOrigin,
) =>
  app.inject({
    method: "PUT",
    url: `${apiKeysPath}/${provider}`,
    headers: { origin },
    cookies: { [sessionCookieName]: token },
    payload: payload as Record<string, unknown>,
  });

const list = (app: FastifyInstance, token: string) =>
  app.inject({
    method: "GET",
    url: apiKeysPath,
    cookies: { [sessionCookieName]: token },
  });

const remove = (
  app: FastifyInstance,
  token: string,
  provider: string,
  origin: string = appOrigin,
) =>
  app.inject({
    method: "DELETE",
    url: `${apiKeysPath}/${provider}`,
    headers: { origin },
    cookies: { [sessionCookieName]: token },
  });

describe(`PUT ${apiKeysPath}/:provider`, () => {
  beforeAll(async () => {
    await ctx.createUser("invalid@parlot.test");
  });

  it("stores the key encrypted and returns only the last four characters", async () => {
    const user = await ctx.createUser("put@parlot.test");
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "put@parlot.test");

    const response = await put(app, token, "openai", {
      key: `  ${openaiKey} `,
    });

    expect(response.statusCode).toBe(200);
    const summary = apiKeySummarySchema.parse(response.json());
    expect(summary).toMatchObject({ provider: "openai", last4: "wxyz" });
    expect(Object.keys(response.json<object>()).sort()).toStrictEqual([
      "createdAt",
      "last4",
      "provider",
    ]);
    expect(response.body).not.toContain(openaiKey);

    const raw = await ctx.db
      .collection(apiKeysCollection)
      .findOne({ userId: user._id, provider: "openai" });
    const encrypted: unknown = raw?.["encryptedKey"];
    expect(encrypted).toBeInstanceOf(Binary);
    expect((encrypted as Binary).sub_type).toBe(6);
    const rawText =
      JSON.stringify(raw) +
      Buffer.from((encrypted as Binary).buffer).toString("latin1");
    expect(rawText).not.toContain(openaiKey);
    expect(rawText).not.toContain("OPENAI-plaintext");
  });

  it("replaces the provider's key", async () => {
    await ctx.createUser("replace@parlot.test");
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "replace@parlot.test");

    await put(app, token, "openai", { key: openaiKey });
    const second = await put(app, token, "openai", {
      key: "sk-proj-REPLACEMENT-key-000000new1",
    });

    expect(second.statusCode).toBe(200);
    const listed = apiKeyListResponseSchema.parse(
      (await list(app, token)).json(),
    );
    expect(listed.keys.map((k) => k.last4)).toStrictEqual(["new1"]);
  });

  it.each([
    ["a missing key", {}],
    ["a short key", { key: "sk-short" }],
    ["a key with spaces", { key: "sk-proj with spaces 0000000000000" }],
    ["a non-string key", { key: 12345 }],
  ])("rejects %s with validation_error", async (_name, payload) => {
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "invalid@parlot.test");

    const response = await put(app, token, "openai", payload);
    expect(response.statusCode).toBe(400);
    expect(apiErrorSchema.parse(response.json()).code).toBe("validation_error");
  });

  it("rejects an unknown provider", async () => {
    await ctx.createUser("unknown@parlot.test");
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "unknown@parlot.test");

    const response = await put(app, token, "bedrock", { key: openaiKey });
    expect(response.statusCode).toBe(400);
    expect(apiErrorSchema.parse(response.json()).code).toBe("validation_error");
  });

  it("requires a session and a same-origin request", async () => {
    await ctx.createUser("guard@parlot.test");
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "guard@parlot.test");

    const anonymous = await app.inject({
      method: "PUT",
      url: apiKeyPath("openai"),
      headers: { origin: appOrigin },
      payload: { key: openaiKey },
    });
    expect(anonymous.statusCode).toBe(401);

    const crossOrigin = await put(
      app,
      token,
      "openai",
      { key: openaiKey },
      "https://evil.example",
    );
    expect(crossOrigin.statusCode).toBe(403);
    expect(apiErrorSchema.parse(crossOrigin.json()).code).toBe("forbidden");
    expect(
      apiKeyListResponseSchema.parse((await list(app, token)).json()).keys,
    ).toStrictEqual([]);
  });

  it("never writes the key to the logs", async () => {
    await ctx.createUser("logs@parlot.test");
    const logs = captureLogs();
    const app = ctx.makeApp(logs);
    const token = await ctx.sessionCookie(app, "logs@parlot.test");

    await put(app, token, "anthropic", { key: anthropicKey });
    await list(app, token);
    expect(logs.text()).not.toContain(anthropicKey);
  });
});

describe(`GET ${apiKeysPath}`, () => {
  it("lists the user's keys sorted by provider, last four only", async () => {
    await ctx.createUser("list@parlot.test");
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "list@parlot.test");
    await put(app, token, "openai", { key: openaiKey });
    await put(app, token, "anthropic", { key: anthropicKey });

    const response = await list(app, token);

    expect(response.statusCode).toBe(200);
    const body = apiKeyListResponseSchema.parse(response.json());
    expect(body.keys.map((k) => [k.provider, k.last4])).toStrictEqual([
      ["anthropic", "1234"],
      ["openai", "wxyz"],
    ]);
    expect(response.body).not.toContain(openaiKey);
    expect(response.body).not.toContain(anthropicKey);
  });

  it("requires a session", async () => {
    const response = await ctx.makeApp().inject({
      method: "GET",
      url: apiKeysPath,
    });
    expect(response.statusCode).toBe(401);
  });
});

describe(`DELETE ${apiKeysPath}/:provider`, () => {
  it("deletes the key with 204, and again when nothing is stored", async () => {
    await ctx.createUser("delete@parlot.test");
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "delete@parlot.test");
    await put(app, token, "openai", { key: openaiKey });

    const first = await remove(app, token, "openai");
    const second = await remove(app, token, "openai");

    expect([first.statusCode, second.statusCode]).toStrictEqual([204, 204]);
    expect(first.body).toBe("");
    expect(
      apiKeyListResponseSchema.parse((await list(app, token)).json()).keys,
    ).toStrictEqual([]);
  });

  it("rejects an unknown provider and a cross-origin request", async () => {
    await ctx.createUser("delete-guard@parlot.test");
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "delete-guard@parlot.test");
    await put(app, token, "openai", { key: openaiKey });

    expect((await remove(app, token, "gemini")).statusCode).toBe(400);
    expect(
      (await remove(app, token, "openai", "https://evil.example")).statusCode,
    ).toBe(403);
    expect(
      apiKeyListResponseSchema.parse((await list(app, token)).json()).keys,
    ).toHaveLength(1);
  });
});

describe("api key isolation", () => {
  it("lets neither user list, replace, or delete the other's keys", async () => {
    await ctx.createUser("alice@parlot.test");
    await ctx.createUser("bob@parlot.test");
    const app = ctx.makeApp();
    const alice = await ctx.sessionCookie(app, "alice@parlot.test");
    const bob = await ctx.sessionCookie(app, "bob@parlot.test");

    await put(app, alice, "openai", { key: openaiKey });
    await put(app, bob, "anthropic", { key: anthropicKey });

    const bobList = apiKeyListResponseSchema.parse(
      (await list(app, bob)).json(),
    );
    expect(bobList.keys.map((k) => k.provider)).toStrictEqual(["anthropic"]);

    // Bob writing and deleting "openai" only touches his own document.
    await put(app, bob, "openai", { key: "sk-proj-BOB-own-key-000000000bob9" });
    await remove(app, bob, "openai");
    await remove(app, bob, "anthropic");

    const aliceList = apiKeyListResponseSchema.parse(
      (await list(app, alice)).json(),
    );
    expect(aliceList.keys.map((k) => [k.provider, k.last4])).toStrictEqual([
      ["openai", "wxyz"],
    ]);
    expect(
      apiKeyListResponseSchema.parse((await list(app, bob)).json()).keys,
    ).toStrictEqual([]);
  });
});

describe(`GET ${mePath} AI source`, () => {
  it("reports none, shared, then byok as keys and access change", async () => {
    const user = await ctx.createUser("source@parlot.test");
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "source@parlot.test");
    const source = async () =>
      meResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: mePath,
            cookies: { [sessionCookieName]: token },
          })
        ).json(),
      ).ai.source;

    expect(await source()).toBe("none");
    await ctx.db
      .collection("users")
      .updateOne({ _id: user._id }, { $set: { sharedKeyEnabled: true } });
    expect(await source()).toBe("shared");
    await put(app, token, "anthropic", { key: anthropicKey });
    expect(await source()).toBe("byok");
    await remove(app, token, "anthropic");
    expect(await source()).toBe("shared");
  });
});
