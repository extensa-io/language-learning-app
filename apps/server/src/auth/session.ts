import type { CookieSerializeOptions } from "@fastify/cookie";
import type {
  FastifyReply,
  FastifyRequest,
  preHandlerAsyncHookHandler,
} from "fastify";
import { ObjectId } from "mongodb";
import {
  sessionCookieName,
  type AiSource,
  type MeResponse,
  type Role,
} from "@parlot/contracts";
import type { UserDocument, UsersRepository } from "@parlot/db";
import { AppError } from "../errors.ts";
import { sessionMaxAgeSeconds, verifySessionToken } from "./token.ts";

/** Resolves where a user's AI calls would go. Replaced by the gateway-backed resolver later. */
export type AiSourceResolver = (user: UserDocument) => Promise<AiSource>;

export const noAiSource: AiSourceResolver = () => Promise.resolve("none");

export type Session = { readonly user: UserDocument };

declare module "fastify" {
  interface FastifyRequest {
    session: Session | null;
  }
}

export const sessionExpiredMessage = "Your session has ended. Sign in again.";
export const forbiddenMessage = "You do not have access to this.";

export const sessionCookieOptions: CookieSerializeOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: sessionMaxAgeSeconds,
};

export const setSessionCookie = (reply: FastifyReply, token: string): void => {
  void reply.setCookie(sessionCookieName, token, sessionCookieOptions);
};

export const clearSessionCookie = (reply: FastifyReply): void => {
  void reply.clearCookie(sessionCookieName, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
  });
};

/**
 * Resolves the session from the cookie: a valid token for an active user whose
 * stored token version still matches. Role always comes from the stored user.
 */
export const resolveSession = async (
  request: FastifyRequest,
  users: UsersRepository,
  secret: string,
): Promise<Session | null> => {
  const token = request.cookies[sessionCookieName];
  if (token === undefined || token === "") return null;
  const claims = await verifySessionToken(token, secret);
  if (claims === null) return null;
  const user = await users.findById(
    ObjectId.createFromHexString(claims.userId),
  );
  if (user === null) return null;
  if (user.status !== "active") return null;
  if (user.tokenVersion !== claims.tokenVersion) return null;
  if (user.role !== claims.role) return null;
  return { user };
};

/** preHandler that requires a valid session and exposes it as `request.session`. */
export const requireAuth =
  (users: UsersRepository, secret: string): preHandlerAsyncHookHandler =>
  async (request) => {
    const session = await resolveSession(request, users, secret);
    if (session === null)
      throw new AppError("unauthenticated", sessionExpiredMessage);
    request.session = session;
  };

/** preHandler, after `requireAuth`, that requires the session user to have `role`. */
export const requireRole =
  (role: Role): preHandlerAsyncHookHandler =>
  async (request) => {
    if (request.session?.user.role !== role)
      throw new AppError("forbidden", forbiddenMessage);
    await Promise.resolve();
  };

export const toMeResponse = async (
  user: UserDocument,
  resolveAiSource: AiSourceResolver,
): Promise<MeResponse> => ({
  user: {
    id: user._id.toHexString(),
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  },
  ai: { source: await resolveAiSource(user) },
});
