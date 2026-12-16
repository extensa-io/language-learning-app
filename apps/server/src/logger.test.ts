import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { articlesPath, sessionCookieName } from "@parlot/contracts";
import { closeClients, getClient, testDatabaseUri } from "@parlot/db";
import { buildApp } from "./app.ts";
import {
  omittedMessage,
  redactedFields,
  redactedValue,
  serializeError,
} from "./logger.ts";
import { appOrigin, createLearnTestContext } from "./lib/learn-test-context.ts";
import { captureLogs } from "./test-support.ts";

afterAll(async () => {
  await closeClients();
});

const secret = "s3cret-should-not-appear";

/** The parsed "request completed" lines of a log capture. */
const requestLines = (text: string): Record<string, unknown>[] =>
  text
    .split("\n")
    .filter((line) => line.includes('"request completed"'))
    .map((line) => JSON.parse(line) as Record<string, unknown>);

const logged = async (
  write: (log: ReturnType<typeof buildApp>["log"]) => void,
): Promise<string> => {
  const logs = captureLogs();
  const app = buildApp({
    db: getClient(testDatabaseUri()).db("unused"),
    version: "0.0.0",
    logLevel: "info",
    logDestination: logs,
  });
  write(app.log);
  await app.close();
  return logs.text();
};

describe("logger redaction", () => {
  it.each(redactedFields)("redacts top-level %s", async (field) => {
    const text = await logged((log) => {
      log.info({ [field]: secret }, "event");
    });
    expect(text).not.toContain(secret);
    expect(text).toContain(redactedValue);
  });

  it.each(redactedFields)("redacts nested %s", async (field) => {
    const text = await logged((log) => {
      log.info({ payload: { [field]: secret } }, "event");
    });
    expect(text).not.toContain(secret);
  });

  it("redacts authorization and cookie request headers", async () => {
    const text = await logged((log) => {
      log.info(
        {
          req: {
            headers: { authorization: `Bearer ${secret}`, cookie: secret },
          },
        },
        "request",
      );
    });
    expect(text).not.toContain(secret);
  });

  it("redacts headers on real requests", async () => {
    const logs = captureLogs();
    const app = buildApp({
      db: getClient(testDatabaseUri()).db("unused"),
      version: "0.0.0",
      logLevel: "info",
      logDestination: logs,
    });
    app.addHook("onRequest", (request, _reply, done) => {
      request.log.info({ headers: request.headers }, "headers");
      done();
    });
    await app.inject({
      url: "/api/nope",
      headers: { authorization: `Bearer ${secret}`, cookie: `sid=${secret}` },
    });
    await app.close();
    expect(logs.text()).toContain("headers");
    expect(logs.text()).not.toContain(secret);
  });

  it("writes one completion line per request without the URL, query or client address", async () => {
    const logs = captureLogs();
    const app = buildApp({
      db: getClient(testDatabaseUri()).db("unused"),
      version: "0.0.0",
      logLevel: "info",
      logDestination: logs,
    });
    await app.inject({ url: `/api/nope?token=${secret}&q=${secret}` });
    await app.inject({ url: `/api/health?q=${secret}` });
    await app.close();
    const lines = requestLines(logs.text());
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      method: "GET",
      route: "(no route)",
      statusCode: 404,
    });
    expect(lines[1]).toMatchObject({
      method: "GET",
      route: "/api/health",
      statusCode: 200,
    });
    for (const line of lines) {
      expect(typeof line["reqId"]).toBe("string");
      expect(typeof line["latencyMs"]).toBe("number");
      expect(line).not.toHaveProperty("url");
      expect(line).not.toHaveProperty("req");
      expect(line).not.toHaveProperty("userId");
    }
    expect(logs.text()).not.toContain("incoming request");
    expect(logs.text()).not.toContain(secret);
  });

  it("never logs request headers through the req serializer", async () => {
    const text = await logged((log) => {
      log.info(
        { req: { method: "GET", url: "/x?key=1", headers: { secret } } },
        "request",
      );
    });
    expect(text).toContain('"url":"/x"');
    expect(text).not.toContain(secret);
  });

  it("keeps unrelated fields", async () => {
    const text = await logged((log) => {
      log.info({ route: "/api/health" }, "event");
    });
    expect(text).toContain("/api/health");
  });
});

describe("error serialization", () => {
  it("drops the message of a MongoDB duplicate-key error but keeps its code", async () => {
    const db = getClient(testDatabaseUri()).db(
      `logger_dupkey_${String(Date.now())}`,
    );
    const collection = db.collection("emails");
    await collection.createIndex({ email: 1 }, { unique: true }, {});
    const email = "lea.private@parlot.test";
    await collection.insertOne({ email });
    let thrown: unknown;
    try {
      await collection.insertOne({ email });
    } catch (error) {
      thrown = error;
    } finally {
      await db.dropDatabase();
    }
    expect(String(thrown)).toContain(email);

    const text = await logged((log) => {
      log.error({ err: thrown }, "request failed");
    });
    expect(text).not.toContain(email);
    expect(text).toContain('"code":"11000"');
    expect(text).toContain(omittedMessage);
  });

  it("keeps the message and stack frames of other errors", () => {
    const serialized = serializeError(
      new Error("connect ECONNREFUSED 10.0.0.5:27017"),
    );
    expect(serialized.type).toBe("Error");
    expect(serialized.message).toBe("connect ECONNREFUSED 10.0.0.5:27017");
    expect(serialized.stack).toMatch(/^\s*at /);
    expect(serialized.stack).not.toContain("ECONNREFUSED");
  });

  it("logs non-Error values by type only", () => {
    expect(serializeError({ token: secret })).toStrictEqual({
      type: "object",
      message: omittedMessage,
      stack: "",
    });
  });
});

describe("request log line with a session", () => {
  const ctx = createLearnTestContext("logger_requests");
  beforeAll(ctx.setUp);
  afterAll(ctx.tearDown);

  it("carries the session user id and the route pattern, never ids or content", async () => {
    const user = await ctx.createUser("logger-lea@parlot.test");
    await ctx.enroll(user);
    const logs = captureLogs();
    const app = ctx.makeApp(logs);
    const cookie = await ctx.sessionCookie(app, "logger-lea@parlot.test");
    const articleId = "6b22e3846a995b5b3658f3c9";
    await app.inject({
      url: `/api/learn/es-ES/articles/${articleId}`,
      cookies: { [sessionCookieName]: cookie },
    });
    await app.inject({
      method: "POST",
      url: articlesPath("es-ES"),
      headers: { origin: appOrigin },
      cookies: { [sessionCookieName]: cookie },
      payload: { kind: "text", text: `${secret} `.repeat(40) },
    });
    await app.close();

    const lines = requestLines(logs.text()).filter(
      (line) => line["userId"] === user._id.toHexString(),
    );
    expect(lines.map((line) => [line["method"], line["route"]])).toStrictEqual([
      ["GET", "/api/learn/:lang/articles/:id"],
      ["POST", "/api/learn/:lang/articles"],
    ]);
    expect(logs.text()).not.toContain(articleId);
    expect(logs.text()).not.toContain(secret);
    expect(logs.text()).not.toContain(cookie);
  });
});
