import type { FastifyPluginAsync } from "fastify";
import {
  apiKeyListResponseSchema,
  apiKeyParamsSchema,
  apiKeyPutSchema,
  apiKeyRoute,
  apiKeysPath,
  apiKeySummarySchema,
  type ApiKeySummary,
} from "@parlot/contracts";
import type {
  ApiKeysRepository,
  StoredApiKey,
  UsersRepository,
} from "@parlot/db";
import { requireAuth } from "../auth/session.ts";
import { AppError, invalidRequestMessage } from "../errors.ts";
import { sessionOf } from "./session.ts";

export type ApiKeyRoutesOptions = {
  readonly users: UsersRepository;
  readonly sessionSecret: string;
  readonly apiKeys: ApiKeysRepository;
};

const toSummary = (stored: StoredApiKey): ApiKeySummary =>
  apiKeySummarySchema.parse({
    provider: stored.provider,
    last4: stored.last4,
    createdAt: stored.createdAt.toISOString(),
  });

/**
 * The signed-in user's own provider keys. Keys are stored encrypted and only the last
 * four characters are ever returned. The owner always comes from the session.
 */
export const apiKeyRoutes: FastifyPluginAsync<ApiKeyRoutesOptions> = async (
  app,
  { users, sessionSecret, apiKeys },
) => {
  app.addHook("preHandler", requireAuth(users, sessionSecret));

  const providerOf = (params: unknown) => {
    const parsed = apiKeyParamsSchema.safeParse(params);
    if (!parsed.success)
      throw new AppError("validation_error", invalidRequestMessage);
    return parsed.data.provider;
  };

  app.get(apiKeysPath, async (request) => {
    const { user } = sessionOf(request);
    const keys = await apiKeys.list(user._id);
    return apiKeyListResponseSchema.parse({ keys: keys.map(toSummary) });
  });

  app.put(apiKeyRoute, async (request) => {
    const { user } = sessionOf(request);
    const provider = providerOf(request.params);
    const body = apiKeyPutSchema.safeParse(request.body);
    if (!body.success)
      throw new AppError("validation_error", invalidRequestMessage);
    return toSummary(await apiKeys.put(user._id, provider, body.data.key));
  });

  app.delete(apiKeyRoute, async (request, reply) => {
    const { user } = sessionOf(request);
    const provider = providerOf(request.params);
    await apiKeys.remove(user._id, provider);
    return reply.status(204).send();
  });

  await Promise.resolve();
};
