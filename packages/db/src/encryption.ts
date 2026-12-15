import {
  Binary,
  ClientEncryption,
  MongoServerError,
  type MongoClient,
} from "mongodb";
import { z } from "zod";

/** Where data keys live unless a caller (tests) chooses another namespace. */
export const defaultKeyVaultNamespace = "encryption.__keyVault";

/** Alternate name of the data key that encrypts bring-your-own API keys. */
export const byokKeyAltName = "byok";

const algorithm = "AEAD_AES_256_CBC_HMAC_SHA_512-Random";

/** BSON binary subtype for client-side encrypted values. */
export const encryptedBinarySubtype = 6;

const masterKeyBytes = 96;

/** `CSFLE_LOCAL_MASTER_KEY`: base64 of exactly 96 random bytes, decoded to a Buffer. */
export const localMasterKeySchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9+/]+={0,2}$/, { error: "must be base64" })
  .transform((value) => Buffer.from(value, "base64"))
  .refine((key) => key.length === masterKeyBytes, {
    error: `must decode to ${String(masterKeyBytes)} bytes`,
  });

export const keyVaultNamespaceSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,63}\.[A-Za-z0-9_.-]{1,120}$/);

export type FieldEncryptionOptions = {
  readonly client: MongoClient;
  readonly masterKey: Buffer;
  readonly keyVaultNamespace?: string;
};

export type FieldEncryption = {
  /** Encrypts with the `byok` data key; the result is BSON binary subtype 6. */
  readonly encrypt: (plaintext: string) => Promise<Binary>;
  /** Decrypts a value written by `encrypt`. Callers keep the plaintext in memory only. */
  readonly decrypt: (ciphertext: Binary) => Promise<string>;
};

const clientEncryption = ({
  client,
  masterKey,
  keyVaultNamespace = defaultKeyVaultNamespace,
}: FieldEncryptionOptions): ClientEncryption =>
  new ClientEncryption(client, {
    keyVaultNamespace: keyVaultNamespaceSchema.parse(keyVaultNamespace),
    kmsProviders: { local: { key: masterKey } },
  });

/** Explicit client-side field level encryption with the local master key. */
export const createFieldEncryption = (
  options: FieldEncryptionOptions,
): FieldEncryption => {
  const encryption = clientEncryption(options);
  return {
    encrypt: (plaintext) =>
      encryption.encrypt(plaintext, { algorithm, keyAltName: byokKeyAltName }),
    decrypt: async (ciphertext) => {
      const value: unknown = await encryption.decrypt(ciphertext);
      return z.string().parse(value);
    },
  };
};

export type EnsureKeyVaultResult = {
  readonly dataKey: "created" | "existing";
};

const duplicateKeyCode = 11000;

/**
 * Prepares the key vault: a unique index on `keyAltNames` and the `byok` data key.
 * Safe to run repeatedly and concurrently; a racing creation loses on the unique index.
 * Run by `pnpm db:migrate`, never at request time.
 */
export const ensureKeyVault = async (
  options: FieldEncryptionOptions,
): Promise<EnsureKeyVaultResult> => {
  const namespace = keyVaultNamespaceSchema.parse(
    options.keyVaultNamespace ?? defaultKeyVaultNamespace,
  );
  const dot = namespace.indexOf(".");
  await options.client
    .db(namespace.slice(0, dot))
    .collection(namespace.slice(dot + 1))
    .createIndex(
      { keyAltNames: 1 },
      {
        name: "keyAltNames_1",
        unique: true,
        partialFilterExpression: { keyAltNames: { $exists: true } },
      },
      undefined,
    );

  const encryption = clientEncryption({
    ...options,
    keyVaultNamespace: namespace,
  });
  if ((await encryption.getKeyByAltName(byokKeyAltName)) !== null)
    return { dataKey: "existing" };
  try {
    await encryption.createDataKey("local", { keyAltNames: [byokKeyAltName] });
  } catch (error) {
    if (error instanceof MongoServerError && error.code === duplicateKeyCode)
      return { dataKey: "existing" };
    throw error;
  }
  return { dataKey: "created" };
};

/** True when `value` is BSON binary written by client-side encryption. */
export const isEncryptedBinary = (value: unknown): value is Binary =>
  value instanceof Binary && value.sub_type === encryptedBinarySubtype;
