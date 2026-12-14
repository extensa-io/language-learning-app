import { afterAll, describe, expect, it } from "vitest";
import { closeClients, getClient } from "./client.ts";
import { parseMigrateEnv, runMigration } from "./migrate.ts";
import { testDatabaseUri, uniqueTestDatabaseName } from "./test-database.ts";

const valid = {
  MONGODB_URI:
    "mongodb://user:s3cret-pass@localhost:27017/?directConnection=true",
  MONGODB_DB: "parlot",
};

describe("parseMigrateEnv", () => {
  it("accepts a valid environment", () => {
    expect(parseMigrateEnv(valid)).toStrictEqual({ ok: true, value: valid });
  });

  it("accepts mongodb+srv URIs", () => {
    const env = { ...valid, MONGODB_URI: "mongodb+srv://cluster.example.net/" };
    expect(parseMigrateEnv(env).ok).toBe(true);
  });

  it.each([
    ["MONGODB_URI", { MONGODB_DB: "parlot" }],
    ["MONGODB_URI", { ...valid, MONGODB_URI: "postgres://s3cret-pass@host" }],
    ["MONGODB_URI", { ...valid, MONGODB_URI: "mongodb://" }],
    ["MONGODB_DB", { MONGODB_URI: valid.MONGODB_URI }],
    ["MONGODB_DB", { ...valid, MONGODB_DB: "bad name/s3cret-pass" }],
  ])("names %s without echoing values", (name, source) => {
    const result = parseMigrateEnv(source);
    expect(result).toStrictEqual({ ok: false, error: [name] });
    expect(JSON.stringify(result)).not.toContain("s3cret-pass");
  });
});

describe("runMigration", () => {
  const name = uniqueTestDatabaseName("db_migrate");

  afterAll(async () => {
    await getClient(testDatabaseUri()).db(name).dropDatabase();
    await closeClients();
  });

  it("applies the empty registry to the real test database", async () => {
    await expect(
      runMigration({ MONGODB_URI: testDatabaseUri(), MONGODB_DB: name }),
    ).resolves.toStrictEqual({ collections: 0, indexes: 0 });
  });
});
