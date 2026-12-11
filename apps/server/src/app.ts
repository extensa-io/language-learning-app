import { fastify, type FastifyInstance } from "fastify";
import type { Db } from "mongodb";
import {
  healthPath,
  healthResponseSchema,
  type DbStatus,
} from "@parlot/contracts";
import type { LogLevel } from "./env.ts";
import { toErrorReply } from "./errors.ts";
import { loggerOptions, type LogDestination } from "./logger.ts";

export type AppDeps = {
  readonly db: Db;
  /** Short commit SHA of the deployment when known, otherwise the package version. */
  readonly version: string;
  readonly logLevel: LogLevel;
  readonly logDestination?: LogDestination;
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

  return app;
};
