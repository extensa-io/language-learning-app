import { z } from "zod";
import { timestampSchema } from "./ids.ts";

export const apiKeysPath = "/api/me/api-keys";
export const apiKeyRoute = "/api/me/api-keys/:provider";
export const apiKeyPath = (provider: ApiKeyProvider): string =>
  `/api/me/api-keys/${provider}`;

/** Providers a learner can bring their own key for. */
export const apiKeyProviderSchema = z.enum(["openai", "anthropic"]);

export type ApiKeyProvider = z.infer<typeof apiKeyProviderSchema>;

export const apiKeyPutSchema = z.object({
  key: z
    .string()
    .trim()
    .min(20)
    .max(512)
    .regex(/^\S+$/, { error: "API keys cannot contain spaces." }),
});

export type ApiKeyPut = z.infer<typeof apiKeyPutSchema>;

/** The only view of a stored key: the full key is never returned. */
export const apiKeySummarySchema = z.object({
  provider: apiKeyProviderSchema,
  last4: z.string().length(4),
  createdAt: timestampSchema,
});

export type ApiKeySummary = z.infer<typeof apiKeySummarySchema>;

export const apiKeyListResponseSchema = z.object({
  keys: z.array(apiKeySummarySchema),
});

export type ApiKeyListResponse = z.infer<typeof apiKeyListResponseSchema>;

export const apiKeyParamsSchema = z.object({ provider: apiKeyProviderSchema });

export type ApiKeyParams = z.infer<typeof apiKeyParamsSchema>;
