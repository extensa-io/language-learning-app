import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Db } from "mongodb";
import { createGateway } from "@parlot/ai";
import { loginPath, sessionCookieName } from "@parlot/contracts";
import {
  applyIndexes,
  closeClients,
  createFieldEncryption,
  createUsersRepository,
  ensureKeyVault,
  getClient,
  testDatabaseUri,
  uniqueTestDatabaseName,
  type UserDocument,
} from "@parlot/db";
import { buildApp } from "../app.ts";
import { hashPassword } from "../auth/password.ts";
import { captureLogs } from "../test-support.ts";

export const appOrigin = "http://localhost:5173";
const sessionSecret = "test-session-secret-0123456789abcdef";
const password = "correct horse battery";

export const bedrock = {
  accessKeyId: "AKIATESTACCESSKEYID0",
  secretAccessKey: "test-bedrock-secret-access-key-0000",
  region: "us-east-1",
};

export type RecordedCall = { readonly url: string; readonly headers: Headers };

/** A fetch stub for provider calls: records requests and answers with `reply`. */
export const providerStub = () => {
  const calls: RecordedCall[] = [];
  let reply: (url: string) => Response = (url) => providerAnswer(url, pong);
  const fetch: typeof globalThis.fetch = (input, init) => {
    const url =
      input instanceof Request
        ? input.url
        : input instanceof URL
          ? input.href
          : input;
    calls.push({ url, headers: new Headers(init?.headers) });
    return Promise.resolve(reply(url));
  };
  return {
    fetch,
    calls,
    answerWith: (next: (url: string) => Response) => {
      reply = next;
    },
  };
};

export const pong = JSON.stringify({ reply: "pong" });

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/** A successful model answer carrying `text`, in the wire format of the URL's provider. */
export const providerAnswer = (url: string, text: string): Response => {
  const host = new URL(url).host;
  if (host === "api.openai.com")
    return json({
      id: "resp_test",
      object: "response",
      created_at: 1_765_000_000,
      status: "completed",
      model: "gpt-6-luna",
      output: [
        {
          type: "message",
          id: "msg_test",
          status: "completed",
          role: "assistant",
          content: [{ type: "output_text", text, annotations: [] }],
        },
      ],
      usage: { input_tokens: 20, output_tokens: 6, total_tokens: 26 },
    });
  if (host === "api.anthropic.com")
    return json({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: "claude-haiku-5-5",
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 20, output_tokens: 6 },
    });
  return json({
    output: { message: { role: "assistant", content: [{ text }] } },
    stopReason: "end_turn",
    usage: { inputTokens: 20, outputTokens: 6, totalTokens: 26 },
  });
};

export const errorAnswer = (status: number): Response =>
  json({ error: { message: "provider said no" } }, status);

/**
 * A real test database with its own key vault, the account and AI routes, and a
 * gateway whose providers are stubbed at the HTTP boundary.
 */
export const createKeysTestContext = (prefix: string) => {
  const client = getClient(testDatabaseUri());
  const dbName = uniqueTestDatabaseName(prefix);
  const db: Db = client.db(dbName);
  const encryptionOptions = {
    client,
    masterKey: randomBytes(96),
    keyVaultNamespace: `${dbName}_vault.__keyVault`,
  };
  const users = createUsersRepository(db);
  const provider = providerStub();
  const apps: FastifyInstance[] = [];

  const makeApp = (logs = captureLogs()): FastifyInstance => {
    const app = buildApp({
      db,
      version: "test",
      logLevel: "info",
      logDestination: logs,
      accounts: {
        sessionSecret,
        appOrigin,
        ai: {
          gateway: createGateway({
            bedrock,
            fetch: provider.fetch,
            maxRetries: 0,
          }),
          encryption: createFieldEncryption(encryptionOptions),
        },
      },
    });
    apps.push(app);
    return app;
  };

  const createUser = async (
    email: string,
    options: { sharedKeyEnabled?: boolean } = {},
  ): Promise<UserDocument> => {
    const result = await users.create({
      email,
      displayName: email.split("@")[0] ?? "User",
      passwordHash: await hashPassword(password),
      role: "learner",
    });
    if (!result.ok) throw new Error(`could not create ${email}`);
    if (options.sharedKeyEnabled === true)
      await db
        .collection("users")
        .updateOne(
          { _id: result.value._id },
          { $set: { sharedKeyEnabled: true } },
        );
    return result.value;
  };

  const sessionCookie = async (
    app: FastifyInstance,
    email: string,
  ): Promise<string> => {
    const response = await app.inject({
      method: "POST",
      url: loginPath,
      headers: { origin: appOrigin },
      payload: { email, password },
    });
    const cookie = response.cookies.find((c) => c.name === sessionCookieName);
    if (cookie === undefined) throw new Error(`no session cookie for ${email}`);
    return cookie.value;
  };

  return {
    db,
    provider,
    makeApp,
    createUser,
    sessionCookie,
    setUp: async () => {
      await applyIndexes(db);
      await ensureKeyVault(encryptionOptions);
    },
    closeApps: async () => {
      await Promise.all(apps.splice(0).map((app) => app.close()));
    },
    tearDown: async () => {
      await db.dropDatabase();
      await client.db(`${dbName}_vault`).dropDatabase();
      await closeClients();
    },
  };
};
