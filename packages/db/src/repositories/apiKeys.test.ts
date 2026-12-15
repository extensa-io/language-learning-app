import { randomBytes } from "node:crypto";
import { Binary, ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeClients, getClient } from "../client.ts";
import { createFieldEncryption, ensureKeyVault } from "../encryption.ts";
import { applyIndexes } from "../indexes.ts";
import { apiKeysCollection } from "../schemas/apiKeys.ts";
import { testDatabaseUri, uniqueTestDatabaseName } from "../test-database.ts";
import { createApiKeysRepository } from "./apiKeys.ts";

const client = getClient(testDatabaseUri());
const dbName = uniqueTestDatabaseName("db_apikeys");
const db = client.db(dbName);
const encryptionOptions = {
  client,
  masterKey: randomBytes(96),
  keyVaultNamespace: `${dbName}_vault.__keyVault`,
};
const keys = createApiKeysRepository(
  db,
  createFieldEncryption(encryptionOptions),
);

const openaiKey = "sk-proj-AAAAAAAAAAAAAAAAAAAAAAAAwxyz";
const anthropicKey = "sk-ant-BBBBBBBBBBBBBBBBBBBBBBBBB1234";

beforeAll(async () => {
  await applyIndexes(db);
  await ensureKeyVault(encryptionOptions);
});

afterAll(async () => {
  await db.dropDatabase();
  await client.db(`${dbName}_vault`).dropDatabase();
  await closeClients();
});

describe("api keys repository", () => {
  it("stores only ciphertext (subtype 6) and the last four characters", async () => {
    const userId = new ObjectId();
    const stored = await keys.put(userId, "openai", openaiKey);

    expect(stored).toMatchObject({ provider: "openai", last4: "wxyz" });
    const raw = await db.collection(apiKeysCollection).findOne({ userId });
    expect(raw?.["encryptedKey"]).toBeInstanceOf(Binary);
    expect((raw?.["encryptedKey"] as Binary).sub_type).toBe(6);
    expect(Object.keys(raw ?? {}).sort()).toStrictEqual([
      "_id",
      "createdAt",
      "encryptedKey",
      "last4",
      "provider",
      "userId",
    ]);
    const serialized =
      JSON.stringify(raw) +
      Buffer.from((raw?.["encryptedKey"] as Binary).buffer).toString("latin1");
    expect(serialized).not.toContain(openaiKey);
    expect(serialized).not.toContain(openaiKey.slice(0, 16));
  });

  it("lists summaries sorted by provider and decrypts for the owner", async () => {
    const userId = new ObjectId();
    await keys.put(userId, "openai", openaiKey);
    await keys.put(userId, "anthropic", anthropicKey);

    const list = await keys.list(userId);
    expect(list.map((k) => [k.provider, k.last4])).toStrictEqual([
      ["anthropic", "1234"],
      ["openai", "wxyz"],
    ]);
    expect(list.every((k) => k.createdAt instanceof Date)).toBe(true);
    expect(JSON.stringify(list)).not.toContain(openaiKey);
    expect((await keys.providers(userId)).sort()).toStrictEqual([
      "anthropic",
      "openai",
    ]);
    expect(await keys.decryptedKeys(userId)).toStrictEqual({
      openai: openaiKey,
      anthropic: anthropicKey,
    });
  });

  it("replaces a provider's key, keeping one document per provider", async () => {
    const userId = new ObjectId();
    const first = await keys.put(userId, "openai", openaiKey);
    const replacement = "sk-proj-CCCCCCCCCCCCCCCCCCCCCCCCnew1";
    const second = await keys.put(userId, "openai", replacement);

    expect(second.last4).toBe("new1");
    expect(second.createdAt.getTime()).toBeGreaterThanOrEqual(
      first.createdAt.getTime(),
    );
    expect(
      await db.collection(apiKeysCollection).countDocuments({ userId }),
    ).toBe(1);
    expect(await keys.decryptedKeys(userId)).toStrictEqual({
      openai: replacement,
    });
  });

  it("keeps one document when the first writes race", async () => {
    const userId = new ObjectId();
    await Promise.all([
      keys.put(userId, "anthropic", anthropicKey),
      keys.put(userId, "anthropic", anthropicKey),
      keys.put(userId, "anthropic", anthropicKey),
    ]);
    expect(
      await db.collection(apiKeysCollection).countDocuments({ userId }),
    ).toBe(1);
  });

  it("removes a key and treats a missing key as already removed", async () => {
    const userId = new ObjectId();
    await keys.put(userId, "openai", openaiKey);
    await keys.remove(userId, "openai");
    await keys.remove(userId, "anthropic");
    expect(await keys.list(userId)).toStrictEqual([]);
    expect(await keys.decryptedKeys(userId)).toStrictEqual({});
  });

  it("isolates owners: no read, replace, or delete reaches another user's keys", async () => {
    const alice = new ObjectId();
    const bob = new ObjectId();
    await keys.put(alice, "openai", openaiKey);

    expect(await keys.list(bob)).toStrictEqual([]);
    expect(await keys.providers(bob)).toStrictEqual([]);
    expect(await keys.decryptedKeys(bob)).toStrictEqual({});

    await keys.put(bob, "openai", "sk-proj-DDDDDDDDDDDDDDDDDDDDDDDDbob9");
    await keys.remove(bob, "openai");

    expect(await keys.decryptedKeys(alice)).toStrictEqual({
      openai: openaiKey,
    });
    expect((await keys.list(alice)).map((k) => k.last4)).toStrictEqual([
      "wxyz",
    ]);
  });

  it("rejects a stored key that is not encrypted", async () => {
    const userId = new ObjectId();
    await db.collection(apiKeysCollection).insertOne({
      userId,
      provider: "openai",
      encryptedKey: new Binary(Buffer.from("plaintext")),
      last4: "text",
      createdAt: new Date(),
    });
    await expect(keys.decryptedKeys(userId)).rejects.toThrow();
  });
});
