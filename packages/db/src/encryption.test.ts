import { randomBytes } from "node:crypto";
import { Binary } from "mongodb";
import { afterAll, describe, expect, it } from "vitest";
import { closeClients, getClient } from "./client.ts";
import {
  byokKeyAltName,
  createFieldEncryption,
  encryptedBinarySubtype,
  ensureKeyVault,
  isEncryptedBinary,
  keyVaultNamespaceSchema,
  localMasterKeySchema,
} from "./encryption.ts";
import { testDatabaseUri, uniqueTestDatabaseName } from "./test-database.ts";

const client = getClient(testDatabaseUri());
const vaultDb = uniqueTestDatabaseName("db_encryption");
const keyVaultNamespace = `${vaultDb}.__keyVault`;
const masterKey = randomBytes(96);
const options = { client, masterKey, keyVaultNamespace };

afterAll(async () => {
  await client.db(vaultDb).dropDatabase();
  await closeClients();
});

describe("localMasterKeySchema", () => {
  it("decodes base64 of 96 bytes", () => {
    const key = randomBytes(96);
    expect(localMasterKeySchema.parse(key.toString("base64"))).toStrictEqual(
      key,
    );
  });

  it.each([
    ["an empty value", ""],
    ["too few bytes", randomBytes(95).toString("base64")],
    ["too many bytes", randomBytes(97).toString("base64")],
    ["non-base64 text", "not base64 at all!"],
  ])("rejects %s", (_name, value) => {
    expect(localMasterKeySchema.safeParse(value).success).toBe(false);
  });
});

describe("keyVaultNamespaceSchema", () => {
  it("accepts db.collection", () => {
    expect(keyVaultNamespaceSchema.parse("encryption.__keyVault")).toBe(
      "encryption.__keyVault",
    );
  });

  it.each(["noDot", ".coll", "db.", "bad db.coll"])("rejects %s", (value) => {
    expect(keyVaultNamespaceSchema.safeParse(value).success).toBe(false);
  });
});

describe("ensureKeyVault", () => {
  it("creates the byok data key once, with a unique keyAltNames index", async () => {
    const results = await Promise.all([
      ensureKeyVault(options),
      ensureKeyVault(options),
    ]);
    expect(results.map((r) => r.dataKey).sort()).toContain("created");
    await expect(ensureKeyVault(options)).resolves.toStrictEqual({
      dataKey: "existing",
    });

    const vault = client.db(vaultDb).collection("__keyVault");
    expect(await vault.countDocuments({ keyAltNames: byokKeyAltName })).toBe(1);
    const index = (await vault.indexes()).find(
      (i) => i.name === "keyAltNames_1",
    );
    expect(index).toMatchObject({
      unique: true,
      partialFilterExpression: { keyAltNames: { $exists: true } },
    });
  });
});

describe("createFieldEncryption", () => {
  const plaintext = "sk-test-0123456789abcdefghijklmnop";

  it("encrypts to subtype 6 without the plaintext and decrypts it back", async () => {
    await ensureKeyVault(options);
    const encryption = createFieldEncryption(options);

    const ciphertext = await encryption.encrypt(plaintext);
    expect(ciphertext.sub_type).toBe(encryptedBinarySubtype);
    expect(isEncryptedBinary(ciphertext)).toBe(true);
    expect(Buffer.from(ciphertext.buffer).toString("latin1")).not.toContain(
      plaintext.slice(3, 20),
    );
    await expect(encryption.decrypt(ciphertext)).resolves.toBe(plaintext);
  });

  it("uses a random algorithm: equal plaintexts encrypt differently", async () => {
    await ensureKeyVault(options);
    const encryption = createFieldEncryption(options);
    const [a, b] = await Promise.all([
      encryption.encrypt(plaintext),
      encryption.encrypt(plaintext),
    ]);
    expect(Buffer.from(a.buffer).equals(Buffer.from(b.buffer))).toBe(false);
  });

  it("cannot decrypt with a different master key", async () => {
    await ensureKeyVault(options);
    const ciphertext = await createFieldEncryption(options).encrypt(plaintext);
    const other = createFieldEncryption({
      ...options,
      masterKey: randomBytes(96),
    });
    await expect(other.decrypt(ciphertext)).rejects.toThrow();
  });

  it("does not treat ordinary binary as encrypted", () => {
    expect(isEncryptedBinary(new Binary(Buffer.from("x")))).toBe(false);
    expect(isEncryptedBinary("x")).toBe(false);
  });
});
