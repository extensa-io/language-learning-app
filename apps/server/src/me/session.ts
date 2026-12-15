import type { FastifyRequest } from "fastify";
import { AppError } from "../errors.ts";
import { sessionExpiredMessage, type Session } from "../auth/session.ts";

/** The verified session; routes run after `requireAuth`, so a missing one is a 401. */
export const sessionOf = (request: FastifyRequest): Session => {
  if (request.session === null)
    throw new AppError("unauthenticated", sessionExpiredMessage);
  return request.session;
};
