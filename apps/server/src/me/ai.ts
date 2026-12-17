import type { FastifyPluginAsync } from "fastify";
import {
  aiTestPath,
  aiTestResultSchema,
  type AiTestResult,
} from "@parlot/contracts";
import type { Gateway } from "@parlot/ai";
import type {
  ApiKeysRepository,
  UserDocument,
  UsersRepository,
} from "@parlot/db";
import { requireAuth, type AiSourceResolver } from "../auth/session.ts";
import { AppError } from "../errors.ts";
import { aiRateLimit } from "../lib/rate-limits.ts";
import { sessionOf } from "./session.ts";

export const needsApiKeyMessage =
  "Add your own OpenAI or Anthropic key, or ask an admin to turn on shared AI access.";
export const providerErrorMessage =
  "The AI provider could not complete the test. Check your key and try again.";

/**
 * Where the user's AI calls go, mirroring the gateway's resolution: an own key
 * (`byok`), else the shared key when enabled (`shared`), else `none`. Only checks
 * which keys exist; nothing is decrypted.
 */
export const createAiSourceResolver =
  (apiKeys: ApiKeysRepository): AiSourceResolver =>
  async (user: UserDocument) => {
    if ((await apiKeys.providers(user._id)).length > 0) return "byok";
    return user.sharedKeyEnabled ? "shared" : "none";
  };

export type AiRoutesOptions = {
  readonly users: UsersRepository;
  readonly sessionSecret: string;
  readonly apiKeys: ApiKeysRepository;
  readonly gateway: Gateway;
};

/** `POST /api/me/ai/test`: one `ping` through the gateway with the user's resolved key. */
export const aiRoutes: FastifyPluginAsync<AiRoutesOptions> = async (
  app,
  { users, sessionSecret, apiKeys, gateway },
) => {
  app.addHook("preHandler", requireAuth(users, sessionSecret));

  app.post(
    aiTestPath,
    { config: aiRateLimit },
    async (request): Promise<AiTestResult> => {
      const { user } = sessionOf(request);
      // Plaintext keys live only for this call.
      const result = await gateway.ping({
        userKeys: await apiKeys.decryptedKeys(user._id),
        sharedKeyEnabled: user.sharedKeyEnabled,
      });
      if (!result.ok) {
        if (result.error.code === "needs_api_key")
          throw new AppError("needs_api_key", needsApiKeyMessage);
        request.log.warn(
          {
            provider: result.error.provider,
            model: result.error.model,
            reason: result.error.reason,
            status: result.error.status,
          },
          "ai test: provider error",
        );
        throw new AppError("provider_error", providerErrorMessage);
      }
      const { source, provider, model, latencyMs } = result.value;
      return aiTestResultSchema.parse({
        ok: true,
        source,
        provider,
        model,
        latencyMs,
      });
    },
  );

  await Promise.resolve();
};
