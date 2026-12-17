import fastifyCookie from "@fastify/cookie";
import fastifyRateLimit from "@fastify/rate-limit";
import { fastify, type FastifyInstance } from "fastify";
import type { Db } from "mongodb";
import { createGateway, type Gateway } from "@parlot/ai";
import {
  healthPath,
  healthResponseSchema,
  type DbStatus,
} from "@parlot/contracts";
import {
  createApiKeysRepository,
  createArticleAnalysesRepository,
  createArticlesRepository,
  createEnrollmentsRepository,
  createFieldEncryption,
  createLanguagesRepository,
  createLearnerItemsRepository,
  createLexemesRepository,
  createReviewsRepository,
  createUsersRepository,
  type ApiKeysRepository,
  type FieldEncryption,
  type UsersRepository,
} from "@parlot/db";
import { adminPrefix, adminRoutes } from "./admin/routes.ts";
import { originCheck } from "./auth/origin.ts";
import { authRoutes } from "./auth/routes.ts";
import { noAiSource, type AiSourceResolver } from "./auth/session.ts";
import type { Env, LogLevel } from "./env.ts";
import { toErrorReply } from "./errors.ts";
import { createGlossFiller } from "./learn/glosses.ts";
import { learnRoutes } from "./learn/routes.ts";
import {
  createLemmatizerClient,
  type LemmatizerClient,
} from "./lib/lemmatizer.ts";
import {
  loggerOptions,
  RequestLogController,
  type LogDestination,
} from "./logger.ts";
import { aiRoutes, createAiSourceResolver } from "./me/ai.ts";
import { apiKeyRoutes } from "./me/api-keys.ts";
import { meRoutes } from "./me/routes.ts";

/** Model access: the gateway and the encryption for users' own keys. */
export type AiDeps = {
  readonly gateway: Gateway;
  readonly encryption: FieldEncryption;
};

/** Configuration for accounts: sessions, the Origin check, and the auth, me and admin routes. */
export type AccountsDeps = {
  readonly sessionSecret: string;
  /** Public origin of the web app; state-changing requests must come from it. */
  readonly appOrigin: string;
  /**
   * Registers the API key and AI test routes and reports the real AI source.
   * Every deployed entrypoint passes it.
   */
  readonly ai?: AiDeps;
  /** Overrides the AI source; defaults to the key-based resolver with `ai`, else `none`. */
  readonly resolveAiSource?: AiSourceResolver;
  /** Registers the Phase 2 learn routes (needs `ai`). Every deployed entrypoint passes it. */
  readonly learn?: LearnDeps;
};

/** Services the learn routes need beyond the accounts and AI dependencies. */
export type LearnDeps = {
  readonly lemmatizer: LemmatizerClient;
};

/** Builds the lemmatizer client from the env. */
export const createLearnDeps = (
  env: Pick<Env, "LEMMATIZER_URL" | "LEMMATIZER_TOKEN">,
): LearnDeps => ({
  lemmatizer: createLemmatizerClient({
    url: env.LEMMATIZER_URL,
    token: env.LEMMATIZER_TOKEN,
  }),
});

/** Builds the gateway (shared Bedrock IAM credentials) and key encryption from the env. */
export const createAiDeps = (
  env: Pick<
    Env,
    | "CSFLE_LOCAL_MASTER_KEY"
    | "AWS_ACCESS_KEY_ID"
    | "AWS_SECRET_ACCESS_KEY"
    | "AWS_REGION"
  >,
  db: Db,
): AiDeps => ({
  gateway: createGateway({
    bedrock: {
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      region: env.AWS_REGION,
    },
  }),
  encryption: createFieldEncryption({
    client: db.client,
    masterKey: env.CSFLE_LOCAL_MASTER_KEY,
  }),
});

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
    logController: new RequestLogController(),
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
  const apiKeys =
    accounts.ai === undefined
      ? null
      : createApiKeysRepository(db, accounts.ai.encryption);
  const routeOptions = {
    users,
    sessionSecret: accounts.sessionSecret,
    resolveAiSource:
      accounts.resolveAiSource ??
      (apiKeys === null ? noAiSource : createAiSourceResolver(apiKeys)),
  };

  app.decorateRequest("session", null);
  app.addHook("onRequest", originCheck(accounts.appOrigin));
  void app.register(fastifyCookie);
  void app.register(fastifyRateLimit, { global: false });
  void app.register(authRoutes, routeOptions);
  void app.register(meRoutes, routeOptions);
  if (accounts.ai !== undefined && apiKeys !== null) {
    const keyOptions = {
      users,
      sessionSecret: accounts.sessionSecret,
      apiKeys,
    };
    void app.register(apiKeyRoutes, keyOptions);
    void app.register(aiRoutes, {
      ...keyOptions,
      gateway: accounts.ai.gateway,
    });
  }
  void app.register(adminRoutes, {
    prefix: adminPrefix,
    users,
    sessionSecret: accounts.sessionSecret,
  });
  if (
    accounts.ai !== undefined &&
    apiKeys !== null &&
    accounts.learn !== undefined
  )
    registerLearn(app, db, {
      users,
      apiKeys,
      sessionSecret: accounts.sessionSecret,
      gateway: accounts.ai.gateway,
      lemmatizer: accounts.learn.lemmatizer,
    });
};

const registerLearn = (
  app: FastifyInstance,
  db: Db,
  base: {
    readonly users: UsersRepository;
    readonly apiKeys: ApiKeysRepository;
    readonly sessionSecret: string;
    readonly gateway: Gateway;
    readonly lemmatizer: LemmatizerClient;
  },
): void => {
  const languages = createLanguagesRepository(db);
  const lexemes = createLexemesRepository(db);
  void app.register(learnRoutes, {
    ...base,
    languages,
    lexemes,
    glosses: createGlossFiller({
      gateway: base.gateway,
      apiKeys: base.apiKeys,
      lexemes,
      languageName: async (code) =>
        (await languages.findEnabled(code))?.name ?? code,
    }),
    enrollments: createEnrollmentsRepository(db),
    learnerItems: createLearnerItemsRepository(db),
    reviews: createReviewsRepository(db),
    articles: createArticlesRepository(db),
    articleAnalyses: createArticleAnalysesRepository(db),
  });
};
