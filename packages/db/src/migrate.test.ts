import { randomBytes } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { closeClients, getClient } from "./client.ts";
import { byokKeyAltName } from "./encryption.ts";
import { parseMigrateEnv, runMigration } from "./migrate.ts";
import { testDatabaseUri, uniqueTestDatabaseName } from "./test-database.ts";

const masterKey = randomBytes(96);

const valid = {
  MONGODB_URI:
    "mongodb://user:s3cret-pass@localhost:27017/?directConnection=true",
  MONGODB_DB: "parlot",
  CSFLE_LOCAL_MASTER_KEY: masterKey.toString("base64"),
};

describe("parseMigrateEnv", () => {
  it("accepts a valid environment and decodes the master key", () => {
    expect(parseMigrateEnv(valid)).toStrictEqual({
      ok: true,
      value: { ...valid, CSFLE_LOCAL_MASTER_KEY: masterKey },
    });
  });

  it("accepts mongodb+srv URIs", () => {
    const env = { ...valid, MONGODB_URI: "mongodb+srv://cluster.example.net/" };
    expect(parseMigrateEnv(env).ok).toBe(true);
  });

  const withoutKey = {
    MONGODB_URI: valid.MONGODB_URI,
    MONGODB_DB: valid.MONGODB_DB,
  };

  it.each([
    ["MONGODB_URI", { ...valid, MONGODB_URI: undefined }],
    ["MONGODB_URI", { ...valid, MONGODB_URI: "postgres://s3cret-pass@host" }],
    ["MONGODB_URI", { ...valid, MONGODB_URI: "mongodb://" }],
    ["MONGODB_DB", { ...valid, MONGODB_DB: undefined }],
    ["MONGODB_DB", { ...valid, MONGODB_DB: "bad name/s3cret-pass" }],
    ["CSFLE_LOCAL_MASTER_KEY", withoutKey],
    [
      "CSFLE_LOCAL_MASTER_KEY",
      { ...valid, CSFLE_LOCAL_MASTER_KEY: randomBytes(32).toString("base64") },
    ],
    [
      "CSFLE_LOCAL_MASTER_KEY",
      { ...valid, CSFLE_LOCAL_MASTER_KEY: "s3cret-pass not base64!" },
    ],
  ])("names %s without echoing values", (name, source) => {
    const result = parseMigrateEnv(source);
    expect(result).toStrictEqual({ ok: false, error: [name] });
    expect(JSON.stringify(result)).not.toContain("s3cret-pass");
  });
});

describe("runMigration", () => {
  const name = uniqueTestDatabaseName("db_migrate");
  const vaultDb = `${name}_vault`;
  const env = {
    MONGODB_URI: testDatabaseUri(),
    MONGODB_DB: name,
    CSFLE_LOCAL_MASTER_KEY: masterKey,
  };
  const options = { keyVaultNamespace: `${vaultDb}.__keyVault` };

  afterAll(async () => {
    const client = getClient(testDatabaseUri());
    await client.db(name).dropDatabase();
    await client.db(vaultDb).dropDatabase();
    await closeClients();
  });

  it("applies the registry and creates the byok data key once", async () => {
    await expect(runMigration(env, options)).resolves.toStrictEqual({
      collections: 7,
      indexes: 10,
      dataKey: "created",
    });
    await expect(runMigration(env, options)).resolves.toStrictEqual({
      collections: 7,
      indexes: 10,
      dataKey: "existing",
    });
    const keys = await getClient(testDatabaseUri())
      .db(vaultDb)
      .collection("__keyVault")
      .find({ keyAltNames: byokKeyAltName })
      .toArray();
    expect(keys).toHaveLength(1);
  });
});
