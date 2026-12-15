import { MongoServerError, ObjectId, type Db } from "mongodb";
import { z } from "zod";
import type { FieldEncryption } from "../encryption.ts";
import {
  apiKeyDocumentSchema,
  apiKeyProviderValueSchema,
  apiKeysCollection,
} from "../schemas/apiKeys.ts";

export type ApiKeyProviderValue = z.infer<typeof apiKeyProviderValueSchema>;

/** The readable part of a stored key. */
export const storedApiKeySchema = apiKeyDocumentSchema.pick({
  provider: true,
  last4: true,
  createdAt: true,
});

export type StoredApiKey = z.infer<typeof storedApiKeySchema>;

/** Plaintext keys for one gateway call; never stored, logged, or returned. */
export type DecryptedApiKeys = Partial<Record<ApiKeyProviderValue, string>>;

const summaryProjection = { _id: 0, provider: 1, last4: 1, createdAt: 1 };

const duplicateKeyCode = 11000;

/**
 * The user-owned `apiKeys` collection. Every function takes the owner's id first,
 * taken from the verified session, and filters on it.
 */
export const createApiKeysRepository = (
  db: Db,
  encryption: FieldEncryption,
) => {
  const keys = db.collection(apiKeysCollection);

  const upsert = async (
    userId: ObjectId,
    provider: ApiKeyProviderValue,
    key: string,
  ): Promise<StoredApiKey> => {
    const stored = apiKeyDocumentSchema.parse({
      _id: new ObjectId(),
      userId,
      provider,
      encryptedKey: await encryption.encrypt(key),
      last4: key.slice(-4),
      createdAt: new Date(),
    });
    const { _id, ...fields } = stored;
    await keys.updateOne(
      { userId, provider },
      { $set: fields, $setOnInsert: { _id } },
      { upsert: true },
    );
    return storedApiKeySchema.parse(stored);
  };

  return {
    /** The user's keys, one per provider, sorted by provider. */
    list: async (userId: ObjectId): Promise<StoredApiKey[]> => {
      const docs = await keys
        .find({ userId }, { projection: summaryProjection })
        .sort({ provider: 1 })
        .toArray();
      return docs.map((doc) => storedApiKeySchema.parse(doc));
    },

    /** Encrypts and stores `key`, replacing the user's key for `provider`. */
    put: async (
      userId: ObjectId,
      provider: ApiKeyProviderValue,
      key: string,
    ): Promise<StoredApiKey> => {
      try {
        return await upsert(userId, provider, key);
      } catch (error) {
        // Two concurrent first writes race on the unique index; the retry updates.
        if (
          error instanceof MongoServerError &&
          error.code === duplicateKeyCode
        )
          return upsert(userId, provider, key);
        throw error;
      }
    },

    /** Deletes the user's key for `provider`, if any. */
    remove: async (
      userId: ObjectId,
      provider: ApiKeyProviderValue,
    ): Promise<void> => {
      await keys.deleteOne({ userId, provider });
    },

    /** Providers the user has a key for, without decrypting anything. */
    providers: async (userId: ObjectId): Promise<ApiKeyProviderValue[]> => {
      const docs = await keys
        .find({ userId }, { projection: { _id: 0, provider: 1 } })
        .toArray();
      return docs.map((doc) =>
        apiKeyProviderValueSchema.parse(doc["provider"]),
      );
    },

    /** Decrypts the user's keys for a single gateway call. */
    decryptedKeys: async (userId: ObjectId): Promise<DecryptedApiKeys> => {
      const docs = await keys.find({ userId }).toArray();
      const result: DecryptedApiKeys = {};
      for (const doc of docs) {
        const stored = apiKeyDocumentSchema.parse(doc);
        result[stored.provider] = await encryption.decrypt(stored.encryptedKey);
      }
      return result;
    },
  };
};

export type ApiKeysRepository = ReturnType<typeof createApiKeysRepository>;
