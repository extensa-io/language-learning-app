import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { ObjectId } from "mongodb";
import {
  adminUserRoute,
  adminUsersPath,
  userCreateSchema,
  userIdParamsSchema,
  userListResponseSchema,
  userSummarySchema,
  userUpdateSchema,
  type UserSummary,
} from "@parlot/contracts";
import type { UserDocument, UsersRepository } from "@parlot/db";
import { hashPassword } from "../auth/password.ts";
import {
  requireAuth,
  requireRole,
  sessionExpiredMessage,
  type Session,
} from "../auth/session.ts";
import { AppError, invalidRequestMessage, notFoundMessage } from "../errors.ts";

export type AdminRoutesOptions = {
  readonly users: UsersRepository;
  readonly sessionSecret: string;
};

/** URL prefix the admin plugin is registered under. */
export const adminPrefix = "/api/admin";

export const duplicateEmailMessage = "A user with this email already exists.";
export const userNotFoundMessage = "That user does not exist.";
export const selfLockoutMessage =
  "You cannot disable your own account or remove your own admin role.";

// Routes are registered relative to the plugin prefix.
const usersPath = adminUsersPath.slice(adminPrefix.length);
const userPath = adminUserRoute.slice(adminPrefix.length);

/** Account metadata only; parsing through the contract drops every other field. */
const toUserSummary = (user: UserDocument): UserSummary =>
  userSummarySchema.parse({
    id: user._id.toHexString(),
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    sharedKeyEnabled: user.sharedKeyEnabled,
  });

const sessionOf = (request: FastifyRequest): Session => {
  if (request.session === null)
    throw new AppError("unauthenticated", sessionExpiredMessage);
  return request.session;
};

const invalid = (): AppError =>
  new AppError("validation_error", invalidRequestMessage);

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

  app.get(usersPath, async () => {
    const all = await users.list();
    return userListResponseSchema.parse({ users: all.map(toUserSummary) });
  });

  app.post(usersPath, async (request, reply) => {
    const body = userCreateSchema.safeParse(request.body);
    if (!body.success) throw invalid();
    const created = await users.create({
      email: body.data.email,
      displayName: body.data.displayName,
      role: body.data.role,
      passwordHash: await hashPassword(body.data.password),
    });
    if (!created.ok) throw new AppError("conflict", duplicateEmailMessage);
    return reply.status(201).send(toUserSummary(created.value));
  });

  app.patch(userPath, async (request) => {
    const params = userIdParamsSchema.safeParse(request.params);
    const body = userUpdateSchema.safeParse(request.body);
    if (!params.success || !body.success) throw invalid();

    const { user: admin } = sessionOf(request);
    const isSelf = admin._id.toHexString() === params.data.id;
    if (
      isSelf &&
      (body.data.status === "disabled" || body.data.role === "learner")
    )
      throw new AppError("forbidden", selfLockoutMessage);

    const updated = await users.updateAccount(
      ObjectId.createFromHexString(params.data.id),
      {
        ...(body.data.status === undefined ? {} : { status: body.data.status }),
        ...(body.data.role === undefined ? {} : { role: body.data.role }),
        ...(body.data.sharedKeyEnabled === undefined
          ? {}
          : { sharedKeyEnabled: body.data.sharedKeyEnabled }),
      },
    );
    if (updated === null) throw new AppError("not_found", userNotFoundMessage);
    return toUserSummary(updated);
  });

  app.all("/*", async () => {
    await Promise.resolve();
    throw new AppError("not_found", notFoundMessage);
  });

  await Promise.resolve();
};
