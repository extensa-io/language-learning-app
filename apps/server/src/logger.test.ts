import { afterAll, describe, expect, it } from "vitest";
import { closeClients, getClient, testDatabaseUri } from "@parlot/db";
import { buildApp } from "./app.ts";
import { redactedFields, redactedValue } from "./logger.ts";
import { captureLogs } from "./test-support.ts";

afterAll(async () => {
  await closeClients();
});

const secret = "s3cret-should-not-appear";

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
      request.log.info({ req: { headers: request.headers } }, "headers");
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

  it("keeps unrelated fields", async () => {
    const text = await logged((log) => {
      log.info({ route: "/api/health" }, "event");
    });
    expect(text).toContain("/api/health");
  });
});
