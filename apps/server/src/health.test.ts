import { afterAll, describe, expect, it } from "vitest";
import {
  closeClients,
  getClient,
  testDatabaseUri,
  uniqueTestDatabaseName,
} from "@parlot/db";
import { healthPath, healthResponseSchema } from "@parlot/contracts";
import { buildApp, dbPingTimeoutMs } from "./app.ts";
import { captureLogs } from "./test-support.ts";

afterAll(async () => {
  await closeClients();
});

describe(`GET ${healthPath}`, () => {
  it("reports db ok against the real test database", async () => {
    const app = buildApp({
      db: getClient(testDatabaseUri()).db(uniqueTestDatabaseName("health")),
      version: "abc1234",
      logLevel: "silent",
    });
    const response = await app.inject({ method: "GET", url: healthPath });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.json()).toStrictEqual({
      status: "ok",
      version: "abc1234",
      db: "ok",
    });
    expect(healthResponseSchema.safeParse(response.json()).success).toBe(true);
  });

  it("reports db down for an unreachable database without leaking details", async () => {
    const host = "127.0.0.1:9";
    const logs = captureLogs();
    const app = buildApp({
      db: getClient(
        `mongodb://probe:hunter2@${host}/?directConnection=true&serverSelectionTimeoutMS=200`,
      ).db("parlot"),
      version: "0.0.0",
      logLevel: "info",
      logDestination: logs,
    });
    const started = Date.now();
    const response = await app.inject({ method: "GET", url: healthPath });
    const elapsed = Date.now() - started;
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toStrictEqual({
      status: "ok",
      version: "0.0.0",
      db: "down",
    });
    expect(elapsed).toBeLessThan(dbPingTimeoutMs + 500);
    for (const leak of [host, "hunter2", "ECONNREFUSED", "Mongo"]) {
      expect(response.body).not.toContain(leak);
      expect(logs.text()).not.toContain(leak);
    }
  });
});
