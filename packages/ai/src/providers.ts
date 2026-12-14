import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import { z } from "zod";
import type { ResolvedCredential } from "./resolve.ts";

/** IAM credentials for the shared Bedrock account, supplied by the server's env. */
export const bedrockCredentialsSchema = z.strictObject({
  accessKeyId: z.string().trim().min(1),
  secretAccessKey: z.string().trim().min(1),
  sessionToken: z.string().trim().min(1).optional(),
  region: z.string().trim().min(1),
});

export type BedrockCredentials = z.infer<typeof bedrockCredentialsSchema>;

export type FetchFunction = typeof globalThis.fetch;

export type ProviderOptions = {
  readonly bedrock: BedrockCredentials;
  readonly fetch?: FetchFunction | undefined;
};

/**
 * Fixed endpoints, so neither `OPENAI_BASE_URL` nor `ANTHROPIC_BASE_URL` in the
 * environment can redirect a user's key elsewhere.
 */
const openaiBaseUrl = "https://api.openai.com/v1";
const anthropicBaseUrl = "https://api.anthropic.com/v1";

/**
 * Builds the model for one call. Providers are created per call with every credential
 * passed explicitly, so no key is cached and none is read from the environment.
 */
export const languageModelFor = (
  credential: ResolvedCredential,
  modelId: string,
  options: ProviderOptions,
): LanguageModel => {
  const fetch = options.fetch ? { fetch: options.fetch } : {};
  switch (credential.provider) {
    case "openai":
      return createOpenAI({
        apiKey: credential.apiKey,
        baseURL: openaiBaseUrl,
        ...fetch,
      })(modelId);
    case "anthropic":
      return createAnthropic({
        apiKey: credential.apiKey,
        baseURL: anthropicBaseUrl,
        ...fetch,
      })(modelId);
    case "bedrock": {
      const { accessKeyId, secretAccessKey, sessionToken, region } =
        options.bedrock;
      return createAmazonBedrock({
        // An empty string disables bearer-token auth, so a stray
        // AWS_BEARER_TOKEN_BEDROCK cannot override the IAM credentials.
        apiKey: "",
        accessKeyId,
        secretAccessKey,
        ...(sessionToken ? { sessionToken } : {}),
        region,
        ...fetch,
      })(modelId);
    }
  }
};
