import { Binary, ObjectId } from "mongodb";
import { z } from "zod";

export const apiKeysCollection = "apiKeys";

export const apiKeyProviderValueSchema = z.enum(["openai", "anthropic"]);

/**
 * A learner's own provider key. `encryptedKey` is client-side encrypted (BSON binary
 * subtype 6); the plaintext is never stored. `last4` is the only readable part.
 */
export const apiKeyDocumentSchema = z.object({
  _id: z.instanceof(ObjectId),
  userId: z.instanceof(ObjectId),
  provider: apiKeyProviderValueSchema,
  encryptedKey: z.instanceof(Binary).refine((value) => value.sub_type === 6, {
    error: "encryptedKey must be encrypted binary",
  }),
  last4: z.string().length(4),
  createdAt: z.date(),
});

export type ApiKeyDocument = z.infer<typeof apiKeyDocumentSchema>;
