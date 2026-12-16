import type { FastifyInstance } from "fastify";
import { ObjectId } from "mongodb";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  apiErrorSchema,
  enrollmentListResponseSchema,
  enrollmentSchema,
  enrollmentsPath,
  progressPath,
  progressSummarySchema,
  reviewQueuePath,
  reviewQueueSchema,
  reviewResultSchema,
  reviewsPath,
  sessionCookieName,
  type ReviewQueue,
} from "@parlot/contracts";
import {
  createReviewsRepository,
  enrollmentsCollection,
  learnerItemsCollection,
  lexemesCollection,
  reviewsCollection,
  type NewEnrollment,
  type UserDocument,
} from "@parlot/db";
import {
  appOrigin,
  createLearnTestContext,
  providerAnswer,
} from "../../lib/learn-test-context.ts";
import { addUtcDays, startOfUtcDay, utcDayKey } from "./days.ts";

const ctx = createLearnTestContext("learn_reviews");

beforeAll(ctx.setUp);
afterEach(ctx.closeApps);
afterAll(ctx.tearDown);

const spanishA1: NewEnrollment = {
  language: "es-ES",
  level: "A1",
  path: "beginner",
  baselineRank: 0,
};

let emailCount = 0;

/** A user with a session on a fresh app; `send` makes authenticated requests. */
const learner = async (
  options: {
    sharedKeyEnabled?: boolean;
    enrollment?: NewEnrollment | null;
  } = {},
) => {
  emailCount += 1;
  const email = `reviews-${String(emailCount)}@parlot.test`;
  const user = await ctx.createUser(
    email,
    options.sharedKeyEnabled === true ? { sharedKeyEnabled: true } : {},
  );
  const app = ctx.makeApp();
  const cookie = await ctx.sessionCookie(app, email);
  if (options.enrollment !== null)
    await ctx.enroll(user, options.enrollment ?? spanishA1);
  return { user, app, send: sender(app, cookie) };
};

const sender =
  (app: FastifyInstance, cookie: string) =>
  (method: "GET" | "POST", url: string, payload?: unknown) =>
    app.inject({
      method,
      url,
      cookies: { [sessionCookieName]: cookie },
      ...(method === "POST" ? { headers: { origin: appOrigin } } : {}),
      ...(payload === undefined ? {} : { payload: payload as object }),
    });

type Send = Awaited<ReturnType<typeof learner>>["send"];

const queue = async (send: Send, limit?: number): Promise<ReviewQueue> => {
  const response = await send(
    "GET",
    `${reviewQueuePath("es-ES")}${limit === undefined ? "" : `?limit=${String(limit)}`}`,
  );
  expect(response.statusCode).toBe(200);
  return reviewQueueSchema.parse(response.json());
};

const answer = async (send: Send, body: Record<string, unknown>) => {
  const response = await send("POST", reviewsPath("es-ES"), {
    latencyMs: 1500,
    ...body,
  });
  expect(response.statusCode).toBe(200);
  return reviewResultSchema.parse(response.json());
};

const errorCode = (response: { json: () => unknown }) =>
  apiErrorSchema.parse(response.json()).code;

const items = () => ctx.db.collection(learnerItemsCollection);
const events = (user: UserDocument) =>
  ctx.db
    .collection(reviewsCollection)
    .find({ "meta.userId": user._id })
    .toArray();

const setDailyNewLimit = (user: UserDocument, limit: number) =>
  ctx.db
    .collection(enrollmentsCollection)
    .updateOne({ userId: user._id }, { $set: { dailyNewLimit: limit } });

/** Makes the user's items due at the given times (by lexeme lemma). */
const makeDue = async (
  user: UserDocument,
  dueByLemma: Record<string, Date>,
) => {
  for (const [lemma, due] of Object.entries(dueByLemma)) {
    const lexeme = await ctx.db
      .collection(lexemesCollection)
      .findOne({ language: "es-ES", lemma });
    if (lexeme === null) throw new Error(`no lexeme ${lemma}`);
    await items().updateOne(
      { userId: user._id, itemId: lexeme._id },
      { $set: { "fsrs.due": due } },
    );
  }
};

describe(`POST and GET ${enrollmentsPath}`, () => {
  it("enrolls at a level, derives the path and lists enrollments", async () => {
    const { send } = await learner({ enrollment: null });
    const created = await send("POST", enrollmentsPath, {
      language: "es-ES",
      level: "B1",
      path: "beginner",
    });
    expect(created.statusCode).toBe(201);
    expect(enrollmentSchema.parse(created.json())).toStrictEqual({
      language: "es-ES",
      level: "B1",
      path: "reader",
      placementCompletedAt: null,
    });
    const stored = await ctx.db
      .collection(enrollmentsCollection)
      .findOne({ language: "es-ES", level: "B1" });
    expect(stored).toMatchObject({ baselineRank: 2000, dailyNewLimit: 10 });

    const list = await send("GET", enrollmentsPath);
    expect(enrollmentListResponseSchema.parse(list.json())).toStrictEqual({
      enrollments: [
        {
          language: "es-ES",
          level: "B1",
          path: "reader",
          placementCompletedAt: null,
        },
      ],
    });
  });

  it("puts A1 and A2 on the beginner path with their baselines", async () => {
    for (const [level, baselineRank] of [
      ["A1", 0],
      ["A2", 1000],
    ] as const) {
      const { user, send } = await learner({ enrollment: null });
      const response = await send("POST", enrollmentsPath, {
        language: "es-ES",
        level,
      });
      expect(enrollmentSchema.parse(response.json()).path).toBe("beginner");
      expect(
        await ctx.db
          .collection(enrollmentsCollection)
          .findOne({ userId: user._id }),
      ).toMatchObject({ baselineRank });
    }
  });

  it("rejects a second enrollment in the same language and keeps the first", async () => {
    const { send } = await learner({ enrollment: null });
    await send("POST", enrollmentsPath, { language: "es-ES", level: "A2" });
    const again = await send("POST", enrollmentsPath, {
      language: "es-ES",
      level: "C1",
    });
    expect(again.statusCode).toBe(409);
    expect(errorCode(again)).toBe("conflict");
    const list = enrollmentListResponseSchema.parse(
      (await send("GET", enrollmentsPath)).json(),
    );
    expect(list.enrollments.map((e) => e.level)).toStrictEqual(["A2"]);
  });

  it("rejects disabled languages, malformed bodies, no session and a foreign Origin", async () => {
    const { app, send } = await learner({ enrollment: null });
    const disabled = await send("POST", enrollmentsPath, {
      language: "fr-FR",
      level: "A1",
    });
    expect(disabled.statusCode).toBe(404);
    expect(errorCode(disabled)).toBe("not_found");

    for (const body of [
      { language: "es-ES", level: "C2" },
      { language: "spanish", level: "A1" },
      { level: "A1" },
    ]) {
      const response = await send("POST", enrollmentsPath, body);
      expect(response.statusCode).toBe(400);
      expect(errorCode(response)).toBe("validation_error");
    }

    const anonymous = await app.inject({ method: "GET", url: enrollmentsPath });
    expect(anonymous.statusCode).toBe(401);
    const foreign = await app.inject({
      method: "POST",
      url: enrollmentsPath,
      headers: { origin: "https://evil.example" },
      payload: { language: "es-ES", level: "A1" },
    });
    expect(foreign.statusCode).toBe(403);
  });

  it("isolates two users' enrollments", async () => {
    const lea = await learner({ enrollment: null });
    const bruno = await learner({ enrollment: null });
    await lea.send("POST", enrollmentsPath, { language: "es-ES", level: "B2" });
    expect(
      enrollmentListResponseSchema.parse(
        (await bruno.send("GET", enrollmentsPath)).json(),
      ).enrollments,
    ).toStrictEqual([]);
    const own = await bruno.send("POST", enrollmentsPath, {
      language: "es-ES",
      level: "A1",
    });
    expect(own.statusCode).toBe(201);
  });
});

describe(`GET ${reviewQueuePath(":lang")}`, () => {
  it("offers new lexemes above the baseline by rank, up to the daily limit", async () => {
    const { user, send } = await learner();
    await setDailyNewLimit(user, 3);
    const { cards } = await queue(send);
    expect(cards.map((card) => card.lemma)).toStrictEqual([
      "de",
      "ser",
      "tener",
    ]);
    expect(cards.every((card) => card.isNew && card.itemId === null)).toBe(
      true,
    );
    expect(await items().countDocuments({ userId: user._id })).toBe(0);
  });

  it("skips lexemes at or below the baseline and respects the limit query", async () => {
    const { send } = await learner({
      enrollment: {
        language: "es-ES",
        level: "A2",
        path: "beginner",
        baselineRank: 1000,
      },
    });
    expect((await queue(send)).cards.map((card) => card.lemma)).toStrictEqual([
      "reunión",
      "madrugada",
    ]);
    expect((await queue(send, 1)).cards).toHaveLength(1);
  });

  it("puts due items first by due time, then new lexemes", async () => {
    const { user, send } = await learner();
    const [de, ser] = (await queue(send, 2)).cards;
    if (de === undefined || ser === undefined)
      throw new Error("expected cards");
    await answer(send, { lexemeId: de.lexemeId, rating: "good" });
    await answer(send, { lexemeId: ser.lexemeId, rating: "good" });
    const now = Date.now();
    await makeDue(user, {
      de: new Date(now - 60_000),
      ser: new Date(now - 3_600_000),
    });

    const { cards } = await queue(send, 4);
    expect(cards.map((card) => [card.lemma, card.isNew])).toStrictEqual([
      ["ser", false],
      ["de", false],
      ["tener", true],
      ["casa", true],
    ]);
    expect(cards[0]?.itemId).not.toBeNull();
  });

  it("counts answered new words against the limit until the UTC day changes", async () => {
    const { user, send } = await learner();
    await setDailyNewLimit(user, 2);
    for (const card of (await queue(send)).cards)
      await answer(send, { lexemeId: card.lexemeId, rating: "easy" });
    // Answered cards are not due yet, and today's new-word allowance is used up.
    expect((await queue(send)).cards).toStrictEqual([]);

    await items().updateMany(
      { userId: user._id },
      { $set: { createdAt: addUtcDays(startOfUtcDay(new Date()), -1) } },
    );
    expect((await queue(send)).cards.map((card) => card.lemma)).toStrictEqual([
      "tener",
      "casa",
    ]);
  });

  it("fills missing glosses for the queue in one batch", async () => {
    const { send } = await learner({ sharedKeyEnabled: true });
    ctx.provider.calls.splice(0);
    ctx.provider.answerWith((url) =>
      providerAnswer(
        url,
        JSON.stringify({
          glosses: [
            { lemma: "de", pos: "ADP", gloss: "of, from" },
            { lemma: "ser", pos: "AUX", gloss: "to be" },
          ],
        }),
      ),
    );
    try {
      const { cards } = await queue(send, 2);
      expect(ctx.provider.calls).toHaveLength(1);
      expect(cards.map((card) => card.gloss)).toStrictEqual([
        "of, from",
        "to be",
      ]);
    } finally {
      await ctx.db
        .collection(lexemesCollection)
        .updateMany({}, { $set: { glosses: {} } });
    }
  });

  it("returns null glosses without failing when no key is available", async () => {
    const { send } = await learner();
    const { cards } = await queue(send, 2);
    expect(cards.map((card) => card.gloss)).toStrictEqual([null, null]);
  });

  it("rejects bad limits, malformed and unenrolled languages", async () => {
    const { send } = await learner();
    for (const limit of ["0", "51", "abc"]) {
      const response = await send(
        "GET",
        `${reviewQueuePath("es-ES")}?limit=${limit}`,
      );
      expect(response.statusCode).toBe(400);
    }
    expect((await send("GET", reviewQueuePath("spanish"))).statusCode).toBe(
      400,
    );
    for (const language of ["fr-FR", "de-DE"]) {
      const response = await send("GET", reviewQueuePath(language));
      expect(response.statusCode).toBe(404);
      expect(errorCode(response)).toBe("not_found");
    }
    const unenrolled = await learner({ enrollment: null });
    expect(
      (await unenrolled.send("GET", reviewQueuePath("es-ES"))).statusCode,
    ).toBe(404);
  });

  it("isolates two users' queues", async () => {
    const lea = await learner();
    const bruno = await learner();
    const [first] = (await queue(lea.send, 1)).cards;
    if (first === undefined) throw new Error("expected a card");
    await answer(lea.send, { lexemeId: first.lexemeId, rating: "again" });
    await makeDue(lea.user, { de: new Date(Date.now() - 1000) });

    const leaCards = (await queue(lea.send, 2)).cards;
    expect(leaCards[0]).toMatchObject({ lemma: "de", isNew: false });
    const brunoCards = (await queue(bruno.send, 2)).cards;
    expect(brunoCards.map((card) => [card.lemma, card.isNew])).toStrictEqual([
      ["de", true],
      ["ser", true],
    ]);
  });
});

describe(`POST ${reviewsPath(":lang")}`, () => {
  it("creates the item on a new card's first answer and writes one event", async () => {
    const { user, send } = await learner();
    const [card] = (await queue(send, 1)).cards;
    if (card === undefined) throw new Error("expected a card");
    const before = Date.now();
    const result = await answer(send, {
      lexemeId: card.lexemeId,
      rating: "good",
      latencyMs: 2400,
    });

    const stored = await items().find({ userId: user._id }).toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      _id: ObjectId.createFromHexString(result.itemId),
      source: "review",
      language: "es-ES",
      fsrs: { reps: 1, state: 1 },
    });
    expect(new Date(result.due).getTime()).toBeGreaterThan(before);
    const written = await events(user);
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({
      itemId: ObjectId.createFromHexString(result.itemId),
      rating: "good",
      latencyMs: 2400,
      meta: { userId: user._id, language: "es-ES" },
    });
  });

  it("rates the existing item for a lexeme or item id without duplicating it", async () => {
    const { user, send } = await learner();
    const [card] = (await queue(send, 1)).cards;
    if (card === undefined) throw new Error("expected a card");
    const first = await answer(send, {
      lexemeId: card.lexemeId,
      rating: "again",
    });
    const second = await answer(send, {
      lexemeId: card.lexemeId,
      rating: "good",
    });
    const third = await answer(send, { itemId: first.itemId, rating: "good" });

    expect(second.itemId).toBe(first.itemId);
    expect(third.itemId).toBe(first.itemId);
    expect(await items().countDocuments({ userId: user._id })).toBe(1);
    expect(await items().findOne({ userId: user._id })).toMatchObject({
      fsrs: { reps: 3 },
    });
    expect(await events(user)).toHaveLength(3);
  });

  it("rejects unknown lexemes, both or neither id and bad ratings", async () => {
    const { user, send } = await learner();
    const unknown = await send("POST", reviewsPath("es-ES"), {
      lexemeId: new ObjectId().toHexString(),
      rating: "good",
      latencyMs: 10,
    });
    expect(unknown.statusCode).toBe(404);
    expect(errorCode(unknown)).toBe("not_found");

    const id = new ObjectId().toHexString();
    for (const body of [
      { itemId: id, lexemeId: id, rating: "good", latencyMs: 10 },
      { rating: "good", latencyMs: 10 },
      { itemId: id, rating: "perfect", latencyMs: 10 },
      { itemId: id, rating: "good", latencyMs: -1 },
    ]) {
      const response = await send("POST", reviewsPath("es-ES"), body);
      expect(response.statusCode).toBe(400);
    }
    expect(await events(user)).toHaveLength(0);
  });

  it("returns not_found for another user's item and leaves it unchanged", async () => {
    const lea = await learner();
    const bruno = await learner();
    const [card] = (await queue(lea.send, 1)).cards;
    if (card === undefined) throw new Error("expected a card");
    const { itemId } = await answer(lea.send, {
      lexemeId: card.lexemeId,
      rating: "good",
    });
    const before = await items().findOne({ userId: lea.user._id });

    const response = await bruno.send("POST", reviewsPath("es-ES"), {
      itemId,
      rating: "again",
      latencyMs: 10,
    });
    expect(response.statusCode).toBe(404);
    expect(errorCode(response)).toBe("not_found");
    expect(await items().findOne({ userId: lea.user._id })).toStrictEqual(
      before,
    );
    expect(await events(bruno.user)).toHaveLength(0);
    expect(await events(lea.user)).toHaveLength(1);
  });

  it("requires an enrollment and the app Origin", async () => {
    const { app, send } = await learner({ enrollment: null });
    const id = new ObjectId().toHexString();
    const response = await send("POST", reviewsPath("es-ES"), {
      lexemeId: id,
      rating: "good",
      latencyMs: 10,
    });
    expect(response.statusCode).toBe(404);
    const foreign = await app.inject({
      method: "POST",
      url: reviewsPath("es-ES"),
      headers: { origin: "https://evil.example" },
      payload: { lexemeId: id, rating: "good", latencyMs: 10 },
    });
    expect(foreign.statusCode).toBe(403);
  });
});

describe(`GET ${progressPath(":lang")}`, () => {
  const progress = async (send: Send) => {
    const response = await send("GET", progressPath("es-ES"));
    expect(response.statusCode).toBe(200);
    return progressSummarySchema.parse(response.json());
  };

  const lastSevenDays = () => {
    const today = startOfUtcDay(new Date());
    return Array.from({ length: 7 }, (_, index) =>
      utcDayKey(addUtcDays(today, index - 6)),
    );
  };

  it("is empty for a new enrollment", async () => {
    const { send } = await learner();
    const summary = await progress(send);
    expect(summary).toStrictEqual({
      counts: { learning: 0, known: 0 },
      dueToday: 0,
      estimatedKnownWords: 0,
      reviewsLast7Days: lastSevenDays().map((day) => ({ day, count: 0 })),
    });
  });

  it("changes after answers", async () => {
    const { user, send } = await learner({
      enrollment: {
        language: "es-ES",
        level: "B1",
        path: "reader",
        baselineRank: 2000,
      },
    });
    expect((await progress(send)).estimatedKnownWords).toBe(2000);
    const [madrugada] = (await queue(send, 1)).cards;
    if (madrugada === undefined) throw new Error("expected a card");
    await answer(send, { lexemeId: madrugada.lexemeId, rating: "again" });
    // An item below the baseline replaces the baseline assumption for that word.
    const casa = await ctx.db
      .collection(lexemesCollection)
      .findOne({ language: "es-ES", lemma: "casa" });
    if (casa === null) throw new Error("no casa");
    await answer(send, { lexemeId: casa._id.toHexString(), rating: "again" });
    // Just after a review every card is recalled; days later these have decayed.
    const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
    await items().updateMany(
      { userId: user._id },
      { $set: { "fsrs.last_review": fiveDaysAgo, "fsrs.due": fiveDaysAgo } },
    );

    const summary = await progress(send);
    expect(summary.counts).toStrictEqual({ learning: 2, known: 0 });
    expect(summary.dueToday).toBe(2);
    expect(summary.estimatedKnownWords).toBe(1999);
    expect(summary.reviewsLast7Days.at(-1)).toStrictEqual({
      day: utcDayKey(new Date()),
      count: 2,
    });
    expect(await events(user)).toHaveLength(2);
  });

  it("counts a freshly reviewed item as known and reports earlier days", async () => {
    const { user, send } = await learner();
    const [card] = (await queue(send, 1)).cards;
    if (card === undefined) throw new Error("expected a card");
    await answer(send, { lexemeId: card.lexemeId, rating: "easy" });
    const twoDaysAgo = addUtcDays(startOfUtcDay(new Date()), -2);
    const earlier = await createReviewsRepository(ctx.db).record(user._id, {
      language: "es-ES",
      itemId: new ObjectId(),
      rating: "good",
      latencyMs: 10,
      ts: twoDaysAgo,
    });
    expect(earlier.ts).toStrictEqual(twoDaysAgo);

    const summary = await progress(send);
    expect(summary.counts).toStrictEqual({ learning: 0, known: 1 });
    expect(summary.estimatedKnownWords).toBe(1);
    expect(summary.reviewsLast7Days.map((day) => day.count)).toStrictEqual([
      0, 0, 0, 0, 1, 0, 1,
    ]);
  });

  it("isolates two users' progress and requires an enrollment", async () => {
    const lea = await learner();
    const bruno = await learner();
    const [card] = (await queue(lea.send, 1)).cards;
    if (card === undefined) throw new Error("expected a card");
    await answer(lea.send, { lexemeId: card.lexemeId, rating: "good" });

    const leaCounts = (await progress(lea.send)).counts;
    expect(leaCounts.learning + leaCounts.known).toBe(1);
    const brunoSummary = await progress(bruno.send);
    expect(brunoSummary.counts).toStrictEqual({ learning: 0, known: 0 });
    expect(brunoSummary.reviewsLast7Days.every((day) => day.count === 0)).toBe(
      true,
    );
    const unenrolled = await learner({ enrollment: null });
    expect(
      (await unenrolled.send("GET", progressPath("es-ES"))).statusCode,
    ).toBe(404);
  });
});
