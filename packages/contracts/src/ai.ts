import { z } from "zod";
import { apiKeyProviderSchema } from "./apiKeys.ts";

export const aiTestPath = "/api/me/ai/test";

/** Every model provider the gateway can call: the learner's own key or the shared Bedrock key. */
export const aiProviderSchema = z.enum(["openai", "anthropic", "bedrock"]);

export type AiProvider = z.infer<typeof aiProviderSchema>;

const aiTestCommon = {
  ok: z.literal(true),
  model: z.string().min(1),
  latencyMs: z.number().int().nonnegative(),
};

/**
 * Successful AI connection test. The source and provider always agree: a learner's
 * own key reaches OpenAI or Anthropic, the shared key reaches Bedrock. Failures are
 * `ApiError` bodies (`needs_api_key`, `provider_error`), not this schema.
 */
export const aiTestResultSchema = z.discriminatedUnion("source", [
  z.object({
    ...aiTestCommon,
    source: z.literal("byok"),
    provider: apiKeyProviderSchema,
  }),
  z.object({
    ...aiTestCommon,
    source: z.literal("shared"),
    provider: z.literal("bedrock"),
  }),
]);

export type AiTestResult = z.infer<typeof aiTestResultSchema>;
