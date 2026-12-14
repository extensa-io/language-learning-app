import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  emailSchema,
  loginPath,
  loginRequestSchema,
  logoutPath,
  meResponseSchema,
} from "@parlot/contracts";
import type { UsersRepository } from "@parlot/db";
import { AppError, invalidRequestMessage } from "../errors.ts";
import { verifyAgainstDummy, verifyPassword } from "./password.ts";
import {
  clearSessionCookie,
  setSessionCookie,
  toMeResponse,
  type AiSourceResolver,
} from "./session.ts";
import { signSessionToken } from "./token.ts";

export type AuthRoutesOptions = {
  readonly users: UsersRepository;
  readonly sessionSecret: string;
  readonly resolveAiSource: AiSourceResolver;
};

export const loginFailedMessage = "Email or password is incorrect.";
export const loginRateLimitedMessage =
  "Too many attempts. Wait a minute and try again.";

export const loginAttemptsPerMinute = 5;

const loginKeySchema = z.object({ email: emailSchema });

/** Attempts are counted per client IP and normalized email, valid or not. */
const loginRateLimitKey = (request: FastifyRequest): string => {
  const parsed = loginKeySchema.safeParse(request.body);
  return `${request.ip}|${parsed.success ? parsed.data.email : ""}`;
};

export const authRoutes: FastifyPluginAsync<AuthRoutesOptions> = async (
  app,
  { users, sessionSecret, resolveAiSource },
) => {
  app.post(
    loginPath,
    {
      config: {
        rateLimit: {
          max: loginAttemptsPerMinute,
          timeWindow: 60_000,
          hook: "preHandler",
          keyGenerator: loginRateLimitKey,
          errorResponseBuilder: () =>
            new AppError("rate_limited", loginRateLimitedMessage),
        },
      },
    },
    async (request, reply) => {
      const body = loginRequestSchema.safeParse(request.body);
      if (!body.success)
        throw new AppError("validation_error", invalidRequestMessage);

      const user = await users.findByEmail(body.data.email);
      const passwordOk =
        user === null
          ? await verifyAgainstDummy(body.data.password)
          : await verifyPassword(user.passwordHash, body.data.password);
      if (user === null || !passwordOk || user.status !== "active")
        throw new AppError("unauthenticated", loginFailedMessage);

      const token = await signSessionToken(
        {
          userId: user._id.toHexString(),
          role: user.role,
          tokenVersion: user.tokenVersion,
        },
        sessionSecret,
      );
      setSessionCookie(reply, token);
      return meResponseSchema.parse(await toMeResponse(user, resolveAiSource));
    },
  );

  // Logout needs no valid session: it always clears the cookie, so a stale or
  // expired cookie can still be removed. The Origin check still applies.
  app.post(logoutPath, async (_request, reply) => {
    clearSessionCookie(reply);
    return reply.status(204).send();
  });

  await Promise.resolve();
};
