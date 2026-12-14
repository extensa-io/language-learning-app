import type { ApiKeyProvider } from "@parlot/contracts";
import { z } from "zod";

/**
 * What the gateway knows about the requesting user's access to models. Keys are
 * decrypted plaintext held only in memory for the duration of one call.
 */
export const keyContextSchema = z.strictObject({
  userKeys: z.strictObject({
    openai: z.string().optional(),
    anthropic: z.string().optional(),
  }),
  sharedKeyEnabled: z.boolean(),
});

export type KeyContext = z.infer<typeof keyContextSchema>;

export type ResolvedCredential =
  | {
      readonly source: "byok";
      readonly provider: ApiKeyProvider;
      readonly apiKey: string;
    }
  | { readonly source: "shared"; readonly provider: "bedrock" };

/** Bring-your-own-key preference order. */
export const byokPreference = [
  "openai",
  "anthropic",
] as const satisfies readonly ApiKeyProvider[];

/**
 * Picks the credential for a chat task: the user's own key (OpenAI, then Anthropic),
 * else the shared Bedrock key when the admin enabled it, else `null` (needs a key).
 */
export const resolveCredential = (
  context: KeyContext,
): ResolvedCredential | null => {
  for (const provider of byokPreference) {
    const apiKey = context.userKeys[provider]?.trim();
    if (apiKey) return { source: "byok", provider, apiKey };
  }
  return context.sharedKeyEnabled
    ? { source: "shared", provider: "bedrock" }
    : null;
};
