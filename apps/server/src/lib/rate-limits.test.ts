import type { FastifyInstance, InjectOptions } from "fastify";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  apiErrorSchema,
  articlesPath,
  reviewQueuePath,
  sessionCookieName,
  wordPath,
  type LemmatizeResponse,
} from "@parlot/contracts";
import { createLexemesRepository } from "@parlot/db";
import { appOrigin, createLearnTestContext } from "./learn-test-context.ts";
import {
  aiRequestsPerMinute,
  ingestionRequestsPerMinute,
  rateLimitedMessage,
  rateLimitWindowMs,
} from "./rate-limits.ts";

const ctx = createLearnTestContext("rate_limits");
const lexemes = createLexemesRepository(ctx.db);

beforeAll(ctx.setUp);
afterEach(async () => {
  vi.useRealTimers();
  await ctx.closeApps();
});
afterAll(ctx.tearDown);

/** An enrolled learner with a session on `app`. */
const learner = async (app: FastifyInstance, email: string) => {
  const user = await ctx.createUser(email);
  await ctx.enroll(user);
  return ctx.sessionCookie(app, email);
};

const send = (app: FastifyInstance, token: string, options: InjectOptions) =>
  app.inject({
    ...options,
    headers: { origin: appOrigin },
    cookies: { [sessionCookieName]: token },
  });

/** Sends `count` requests one after another and returns their status codes. */
const statuses = async (
  app: FastifyInstance,
  token: string,
  options: InjectOptions,
  count: number,
) => {
  const codes: number[] = [];
  for (let i = 0; i < count; i += 1)
    codes.push((await send(app, token, options)).statusCode);
  return codes;
};

const expectRateLimited = async (
  app: FastifyInstance,
  token: string,
  options: InjectOptions,
) => {
  const response = await send(app, token, options);
  expect(response.statusCode).toBe(429);
  expect(apiErrorSchema.parse(response.json())).toStrictEqual({
    code: "rate_limited",
    message: rateLimitedMessage,
  });
};

const wordLookup = async (): Promise<InjectOptions> => {
  const [lexeme] = await lexemes.nextNew("es-ES", 0, [], 1);
  if (lexeme === undefined) throw new Error("no lexeme seeded");
  return { method: "GET", url: wordPath("es-ES", lexeme._id.toHexString()) };
};

const reviewQueue: InjectOptions = {
  method: "GET",
  url: reviewQueuePath("es-ES"),
};

// Every article is new text so ingestion is not short-circuited by duplicates.
let articleNumber = 0;
const newArticle = (): InjectOptions => {
  articleNumber += 1;
  const text = `Artículo ${String(articleNumber)}. ${"Una casa grande. ".repeat(15)}`;
  return {
    method: "POST",
    url: articlesPath("es-ES"),
    payload: { kind: "text", text },
  };
};

/** Every run of letters is a noun whose lemma is its lowercase form. */
const nounsOnly = (_language: string, text: string): LemmatizeResponse => ({
  tokens: [...text.matchAll(/\p{L}+/gu)].map((match) => ({
    text: match[0],
    lemma: match[0].toLowerCase(),
    pos: "NOUN",
    start: match.index,
    end: match.index + match[0].length,
    isAlpha: true,
    isPunct: false,
  })),
  sentences: [{ start: 0, end: text.length }],
});

beforeEach(() => {
  ctx.lemmatizer.answerWith(nounsOnly);
});

describe("AI-backed routes", () => {
  it(`allow ${String(aiRequestsPerMinute)} word lookups a minute, then answer 429`, async () => {
    const app = ctx.makeApp();
    const token = await learner(app, "words-limit@parlot.test");
    const lookup = await wordLookup();
    expect(
      new Set(await statuses(app, token, lookup, aiRequestsPerMinute)),
    ).toStrictEqual(new Set([200]));
    await expectRateLimited(app, token, lookup);
  });

  it(`allow ${String(aiRequestsPerMinute)} review queue requests a minute, then answer 429`, async () => {
    const app = ctx.makeApp();
    const token = await learner(app, "queue-limit@parlot.test");
    expect(
      new Set(await statuses(app, token, reviewQueue, aiRequestsPerMinute)),
    ).toStrictEqual(new Set([200]));
    await expectRateLimited(app, token, reviewQueue);
  });

  it("reset after the window", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const app = ctx.makeApp();
    const token = await learner(app, "queue-reset@parlot.test");
    await statuses(app, token, reviewQueue, aiRequestsPerMinute);
    await expectRateLimited(app, token, reviewQueue);
    vi.setSystemTime(Date.now() + rateLimitWindowMs + 1_000);
    expect((await send(app, token, reviewQueue)).statusCode).toBe(200);
  });

  it("count each user separately", async () => {
    const app = ctx.makeApp();
    const lea = await learner(app, "queue-lea@parlot.test");
    const bruno = await learner(app, "queue-bruno@parlot.test");
    await statuses(app, lea, reviewQueue, aiRequestsPerMinute);
    await expectRateLimited(app, lea, reviewQueue);
    expect((await send(app, bruno, reviewQueue)).statusCode).toBe(200);
  });

  it("count each route separately", async () => {
    const app = ctx.makeApp();
    const token = await learner(app, "routes-apart@parlot.test");
    await statuses(app, token, reviewQueue, aiRequestsPerMinute);
    await expectRateLimited(app, token, reviewQueue);
    expect((await send(app, token, await wordLookup())).statusCode).toBe(200);
  });
});

describe("article ingestion", () => {
  it(`allows ${String(ingestionRequestsPerMinute)} articles a minute, then answers 429`, async () => {
    const app = ctx.makeApp();
    const token = await learner(app, "ingest-limit@parlot.test");
    const codes: number[] = [];
    for (let i = 0; i < ingestionRequestsPerMinute; i += 1)
      codes.push((await send(app, token, newArticle())).statusCode);
    expect(new Set(codes)).toStrictEqual(new Set([201]));
    const calls = ctx.lemmatizer.calls.length;
    await expectRateLimited(app, token, newArticle());
    // A limited request never reaches the lemmatizer.
    expect(ctx.lemmatizer.calls).toHaveLength(calls);
  });

  it("resets after the window and counts each user separately", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const app = ctx.makeApp();
    const lea = await learner(app, "ingest-lea@parlot.test");
    const bruno = await learner(app, "ingest-bruno@parlot.test");
    for (let i = 0; i < ingestionRequestsPerMinute; i += 1)
      await send(app, lea, newArticle());
    await expectRateLimited(app, lea, newArticle());
    expect((await send(app, bruno, newArticle())).statusCode).toBe(201);
    vi.setSystemTime(Date.now() + rateLimitWindowMs + 1_000);
    expect((await send(app, lea, newArticle())).statusCode).toBe(201);
  });
});

describe("order of checks", () => {
  it("rejects a missing session with 401 before counting", async () => {
    const app = ctx.makeApp();
    for (let i = 0; i <= aiRequestsPerMinute; i += 1) {
      const response = await app.inject({
        ...reviewQueue,
        headers: { origin: appOrigin },
      });
      expect(response.statusCode).toBe(401);
    }
  });

  it("rejects an unenrolled language with 404 before counting", async () => {
    const app = ctx.makeApp();
    await ctx.createUser("not-enrolled-limit@parlot.test");
    const token = await ctx.sessionCookie(
      app,
      "not-enrolled-limit@parlot.test",
    );
    const codes = await statuses(
      app,
      token,
      reviewQueue,
      aiRequestsPerMinute + 1,
    );
    expect(new Set(codes)).toStrictEqual(new Set([404]));
  });
});
