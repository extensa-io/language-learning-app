import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Db } from "mongodb";
import { createGateway } from "@parlot/ai";
import {
  err,
  loginPath,
  ok,
  sessionCookieName,
  type LemmatizeResponse,
} from "@parlot/contracts";
import {
  applyIndexes,
  closeClients,
  createEnrollmentsRepository,
  createFieldEncryption,
  createUsersRepository,
  ensureKeyVault,
  getClient,
  importLexicon,
  seedLanguages,
  testDatabaseUri,
  uniqueTestDatabaseName,
  type LexiconFile,
  type NewEnrollment,
  type UserDocument,
} from "@parlot/db";
import { buildApp } from "../app.ts";
import { hashPassword } from "../auth/password.ts";
import { appOrigin, bedrock, providerStub } from "../me/test-context.ts";
import { captureLogs } from "../test-support.ts";
import type { LemmatizerClient, LemmatizerError } from "./lemmatizer.ts";

export { appOrigin, providerAnswer, errorAnswer } from "../me/test-context.ts";

const sessionSecret = "test-session-secret-0123456789abcdef";
const password = "correct horse battery";

/** A small Spanish lexicon: enough for queues, statuses and glosses in tests. */
export const spanishTestLexicon: LexiconFile = {
  language: "es-ES",
  entries: [
    { lemma: "de", pos: "ADP", rank: 1, cefrBand: "A1" },
    { lemma: "ser", pos: "AUX", rank: 2, cefrBand: "A1" },
    { lemma: "tener", pos: "VERB", rank: 3, cefrBand: "A1" },
    { lemma: "casa", pos: "NOUN", rank: 4, cefrBand: "A1" },
    { lemma: "uno", pos: "DET", rank: 5, cefrBand: "A1" },
    { lemma: "reunión", pos: "NOUN", rank: 1500, cefrBand: "A2" },
    { lemma: "madrugada", pos: "NOUN", rank: 3000, cefrBand: "B1" },
  ],
};

/** The B1 enrollment from the contract fixtures: baseline rank 2,000. */
export const spanishB1: NewEnrollment = {
  language: "es-ES",
  level: "B1",
  path: "reader",
  baselineRank: 2000,
};

/** A lemmatizer that answers from a fixed table and records requests. */
export const lemmatizerStub = () => {
  const calls: { language: string; text: string }[] = [];
  let answer: (
    language: string,
    text: string,
  ) => LemmatizeResponse | LemmatizerError = () => ({
    tokens: [],
    sentences: [],
  });
  const client: LemmatizerClient = {
    lemmatize: (language, text) => {
      calls.push({ language, text });
      const result = answer(language, text);
      return Promise.resolve("code" in result ? err(result) : ok(result));
    },
  };
  return {
    client,
    calls,
    answerWith: (next: typeof answer) => {
      answer = next;
    },
  };
};

/**
 * A real test database with seeded languages and a small Spanish lexicon, the
 * account, AI and learn routes, model providers stubbed at the HTTP boundary and an
 * in-memory lemmatizer.
 */
export const createLearnTestContext = (prefix: string) => {
  const client = getClient(testDatabaseUri());
  const dbName = uniqueTestDatabaseName(prefix);
  const db: Db = client.db(dbName);
  const encryptionOptions = {
    client,
    masterKey: randomBytes(96),
    keyVaultNamespace: `${dbName}_vault.__keyVault`,
  };
  const users = createUsersRepository(db);
  const enrollments = createEnrollmentsRepository(db);
  const provider = providerStub();
  const lemmatizer = lemmatizerStub();
  const apps: FastifyInstance[] = [];

  const makeApp = (logs = captureLogs()): FastifyInstance => {
    const app = buildApp({
      db,
      version: "test",
      logLevel: "info",
      logDestination: logs,
      accounts: {
        sessionSecret,
        appOrigin,
        ai: {
          gateway: createGateway({
            bedrock,
            fetch: provider.fetch,
            maxRetries: 0,
          }),
          encryption: createFieldEncryption(encryptionOptions),
        },
        learn: { lemmatizer: lemmatizer.client },
      },
    });
    apps.push(app);
    return app;
  };

  const createUser = async (
    email: string,
    options: { sharedKeyEnabled?: boolean } = {},
  ): Promise<UserDocument> => {
    const result = await users.create({
      email,
      displayName: email.split("@")[0] ?? "User",
      passwordHash: await hashPassword(password),
      role: "learner",
    });
    if (!result.ok) throw new Error(`could not create ${email}`);
    if (options.sharedKeyEnabled !== true) return result.value;
    await db
      .collection("users")
      .updateOne(
        { _id: result.value._id },
        { $set: { sharedKeyEnabled: true } },
      );
    return { ...result.value, sharedKeyEnabled: true };
  };

  const sessionCookie = async (
    app: FastifyInstance,
    email: string,
  ): Promise<string> => {
    const response = await app.inject({
      method: "POST",
      url: loginPath,
      headers: { origin: appOrigin },
      payload: { email, password },
    });
    const cookie = response.cookies.find((c) => c.name === sessionCookieName);
    if (cookie === undefined) throw new Error(`no session cookie for ${email}`);
    return cookie.value;
  };

  return {
    db,
    provider,
    lemmatizer,
    makeApp,
    createUser,
    sessionCookie,
    enroll: (user: UserDocument, enrollment: NewEnrollment = spanishB1) =>
      enrollments.create(user._id, enrollment),
    setUp: async () => {
      await applyIndexes(db);
      await ensureKeyVault(encryptionOptions);
      await seedLanguages(db);
      await importLexicon(db, spanishTestLexicon);
    },
    closeApps: async () => {
      await Promise.all(apps.splice(0).map((app) => app.close()));
    },
    tearDown: async () => {
      await db.dropDatabase();
      await client.db(`${dbName}_vault`).dropDatabase();
      await closeClients();
    },
  };
};
