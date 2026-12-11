import { afterAll, describe, expect, it, vi } from "vitest";
import { MongoClient } from "mongodb";
import {
  closeClients,
  getClient,
  testDatabaseUri,
  uniqueTestDatabaseName,
} from "@parlot/db";
import { healthPath, healthResponseSchema } from "@parlot/contracts";
import { buildApp, dbPingTimeoutMs } from "./app.ts";
import {
  captureLogs,
  firstMongoHost,
  startStallingProxy,
} from "./test-support.ts";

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

  const proxyTarget = firstMongoHost(testDatabaseUri());

  it.skipIf(proxyTarget === null)(
    "aborts a ping that stalls after the connection is established",
    async () => {
      if (proxyTarget === null) return;
      const proxy = await startStallingProxy(proxyTarget);
      const client = new MongoClient(
        `mongodb://127.0.0.1:${String(proxy.port)}/?directConnection=true`,
        {
          monitorCommands: true,
          maxPoolSize: 2,
          serverSelectionTimeoutMS: 2_000,
        },
      );
      let started = 0;
      let finished = 0;
      client.on("commandStarted", () => {
        started += 1;
      });
      client.on("commandSucceeded", () => {
        finished += 1;
      });
      client.on("commandFailed", () => {
        finished += 1;
      });
      const app = buildApp({
        db: client.db(uniqueTestDatabaseName("health_stall")),
        version: "0.0.0",
        logLevel: "silent",
      });
      try {
        const before = await app.inject({ method: "GET", url: healthPath });
        expect(before.json()).toMatchObject({ db: "ok" });

        proxy.stall();
        // More stalled probes than pool slots: each must be cancelled to free its slot.
        for (let probe = 0; probe < 4; probe += 1) {
          const started = Date.now();
          const response = await app.inject({ method: "GET", url: healthPath });
          expect(response.json()).toMatchObject({ db: "down" });
          expect(Date.now() - started).toBeLessThan(dbPingTimeoutMs + 500);
        }
        // No command may be left waiting on the stalled connection.
        await vi.waitFor(
          () => {
            expect(finished).toBe(started);
          },
          { timeout: 2_000 },
        );
      } finally {
        await app.close();
        await proxy.close();
        await client.close(true);
      }
    },
    15_000,
  );
});
