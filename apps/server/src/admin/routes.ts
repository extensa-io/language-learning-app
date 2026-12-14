import type { FastifyPluginAsync } from "fastify";
import type { UsersRepository } from "@parlot/db";
import { requireAuth, requireRole } from "../auth/session.ts";
import { AppError, notFoundMessage } from "../errors.ts";

export type AdminRoutesOptions = {
  readonly users: UsersRepository;
  readonly sessionSecret: string;
};

/** URL prefix the admin plugin is registered under. */
export const adminPrefix = "/api/admin";

/**
 * Every route in this plugin requires an admin session, checked on the server for
 * each request. Admin routes are added here, never in `app.ts`. Unknown admin
 * paths answer 401/403 to non-admins before 404, so they reveal nothing.
 */
export const adminRoutes: FastifyPluginAsync<AdminRoutesOptions> = async (
  app,
  { users, sessionSecret },
) => {
  app.addHook("preHandler", requireAuth(users, sessionSecret));
  app.addHook("preHandler", requireRole("admin"));

  app.all("/*", async () => {
    await Promise.resolve();
    throw new AppError("not_found", notFoundMessage);
  });

  await Promise.resolve();
};
