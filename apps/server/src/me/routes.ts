import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { mePath, meResponseSchema, meUpdateSchema } from "@parlot/contracts";
import type { UsersRepository } from "@parlot/db";
import {
  requireAuth,
  sessionExpiredMessage,
  toMeResponse,
  type AiSourceResolver,
  type Session,
} from "../auth/session.ts";
import { AppError, invalidRequestMessage } from "../errors.ts";

export type MeRoutesOptions = {
  readonly users: UsersRepository;
  readonly sessionSecret: string;
  readonly resolveAiSource: AiSourceResolver;
};

const sessionOf = (request: FastifyRequest): Session => {
  if (request.session === null)
    throw new AppError("unauthenticated", sessionExpiredMessage);
  return request.session;
};

/** Routes for the signed-in user. Every query uses the id from the verified session. */
export const meRoutes: FastifyPluginAsync<MeRoutesOptions> = async (
  app,
  { users, sessionSecret, resolveAiSource },
) => {
  app.addHook("preHandler", requireAuth(users, sessionSecret));

  app.get(mePath, async (request) => {
    const { user } = sessionOf(request);
    return meResponseSchema.parse(await toMeResponse(user, resolveAiSource));
  });

  app.patch(mePath, async (request) => {
    const { user } = sessionOf(request);
    const body = meUpdateSchema.safeParse(request.body);
    if (!body.success)
      throw new AppError("validation_error", invalidRequestMessage);
    const updated = await users.updateDisplayName(
      user._id,
      body.data.displayName,
    );
    if (updated === null)
      throw new AppError("unauthenticated", sessionExpiredMessage);
    return meResponseSchema.parse(await toMeResponse(updated, resolveAiSource));
  });

  await Promise.resolve();
};
