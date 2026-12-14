import { afterAll, describe, expect, it } from "vitest";
import { closeClients, getClient } from "./client.ts";
import { testDatabaseUri } from "./test-database.ts";

afterAll(async () => {
  await closeClients();
});

describe("getClient", () => {
  it("returns the same client for the same URI", () => {
    expect(getClient(testDatabaseUri())).toBe(getClient(testDatabaseUri()));
  });

  it("caps the connection pool at 10", () => {
    expect(getClient(testDatabaseUri()).options.maxPoolSize).toBe(10);
  });

  it("connects to the real test database", async () => {
    const reply = await getClient(testDatabaseUri())
      .db("admin")
      .command({ ping: 1 });
    expect(reply["ok"]).toBe(1);
  });

  it("creates a fresh client after closeClients", async () => {
    const before = getClient(testDatabaseUri());
    await closeClients();
    expect(getClient(testDatabaseUri())).not.toBe(before);
  });
});
