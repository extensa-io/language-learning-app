import fastifyCookie from "@fastify/cookie";
import fastifyRateLimit from "@fastify/rate-limit";
import { fastify, type FastifyInstance } from "fastify";
import type { Db } from "mongodb";
import {
  healthPath,
  healthResponseSchema,
  type DbStatus,
} from "@parlot/contracts";
import { createUsersRepository } from "@parlot/db";
import { adminPrefix, adminRoutes } from "./admin/routes.ts";
import { originCheck } from "./auth/origin.ts";
import { authRoutes } from "./auth/routes.ts";
import { noAiSource, type AiSourceResolver } from "./auth/session.ts";
import type { LogLevel } from "./env.ts";
import { toErrorReply } from "./errors.ts";
import { loggerOptions, type LogDestination } from "./logger.ts";
import { meRoutes } from "./me/routes.ts";

/** Configuration for accounts: sessions, the Origin check, and the auth, me and admin routes. */
export type AccountsDeps = {
  readonly sessionSecret: string;
  /** Public origin of the web app; state-changing requests must come from it. */
  readonly appOrigin: string;
  /** Defaults to reporting no AI source. */
  readonly resolveAiSource?: AiSourceResolver;
};

export type AppDeps = {
  readonly db: Db;
  /** Short commit SHA of the deployment when known, otherwise the package version. */
  readonly version: string;
  readonly logLevel: LogLevel;
  readonly logDestination?: LogDestination;
  /** Registers the account routes. Every deployed entrypoint passes it. */
  readonly accounts?: AccountsDeps;
  /** Trust `X-Forwarded-For` for the client IP. Only behind a proxy that sets it (Vercel). */
  readonly trustProxy?: boolean;
};

export const dbPingTimeoutMs = 1_000;

/**
 * Pings within the deadline. When the deadline passes the command is aborted, so a
 * stalled connection is released instead of holding a pool slot indefinitely.
 */
const pingDb = async (db: Db): Promise<DbStatus> => {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<"down">((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve("down");
    }, dbPingTimeoutMs);
  });
  const ping = db
    .command({ ping: 1 }, { signal: controller.signal })
    .then((): DbStatus => "ok")
    .catch((): DbStatus => "down");
  try {
    return await Promise.race([ping, timeout]);
  } finally {
    clearTimeout(timer);
  }
};

export const buildApp = (deps: AppDeps): FastifyInstance => {
  const app = fastify({
    logger: loggerOptions(deps.logLevel, deps.logDestination),
    trustProxy: deps.trustProxy ?? false,
  });

  app.setErrorHandler(async (error, request, reply) => {
    const { status, body } = toErrorReply(error);
    if (status >= 500) request.log.error({ err: error }, "request failed");
    return reply.status(status).send(body);
  });

  app.setNotFoundHandler(async (_request, reply) => {
    const { status, body } = toErrorReply({ statusCode: 404 });
    return reply.status(status).send(body);
  });

  app.get(healthPath, async (request, reply) => {
    const db = await pingDb(deps.db);
    if (db === "down") request.log.warn("health: database ping failed");
    const body = healthResponseSchema.parse({
      status: "ok",
      version: deps.version,
      db,
    });
    return reply.header("cache-control", "no-store").send(body);
  });

  if (deps.accounts !== undefined)
    registerAccounts(app, deps.db, deps.accounts);

  return app;
};

const registerAccounts = (
  app: FastifyInstance,
  db: Db,
  accounts: AccountsDeps,
): void => {
  const users = createUsersRepository(db);
  const routeOptions = {
    users,
    sessionSecret: accounts.sessionSecret,
    resolveAiSource: accounts.resolveAiSource ?? noAiSource,
  };

  app.decorateRequest("session", null);
  app.addHook("onRequest", originCheck(accounts.appOrigin));
  void app.register(fastifyCookie);
  void app.register(fastifyRateLimit, { global: false });
  void app.register(authRoutes, routeOptions);
  void app.register(meRoutes, routeOptions);
  void app.register(adminRoutes, {
    prefix: adminPrefix,
    users,
    sessionSecret: accounts.sessionSecret,
  });
};
