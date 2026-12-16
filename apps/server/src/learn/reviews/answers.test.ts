import { fastify } from "fastify";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { apiErrorSchema, reviewsPath } from "@parlot/contracts";
import {
  createEnrollmentsRepository,
  createLanguagesRepository,
  createLearnerItemsRepository,
  createLexemesRepository,
  createReviewsRepository,
  lexemesCollection,
  reviewsCollection,
  type ReviewsRepository,
  type UserDocument,
} from "@parlot/db";
import { toErrorReply } from "../../errors.ts";
import { createLearnTestContext } from "../../lib/learn-test-context.ts";
import { answerRoutes } from "./answers.ts";

const ctx = createLearnTestContext("learn_answers");
const learnerItems = createLearnerItemsRepository(ctx.db);
const lexemes = createLexemesRepository(ctx.db);
const languages = createLanguagesRepository(ctx.db);
const enrollments = createEnrollmentsRepository(ctx.db);
const realReviews = createReviewsRepository(ctx.db);
const failingReviews: ReviewsRepository = {
  ...realReviews,
  record: () => Promise.reject(new Error("time-series write failed")),
};

beforeAll(ctx.setUp);
afterEach(ctx.closeApps);
afterAll(ctx.tearDown);

const enrolledUser = async (email: string): Promise<UserDocument> => {
  const user = await ctx.createUser(email);
  await ctx.enroll(user);
  return user;
};

/** The answer route for `user` in `es-ES`, with the given review store. */
const answerApp = async (user: UserDocument, reviews: ReviewsRepository) => {
  const language = await languages.findEnabled("es-ES");
  const enrollment = await enrollments.find(user._id, "es-ES");
  if (language === null || enrollment === null)
    throw new Error("expected an enrollment");
  const app = fastify();
  app.decorateRequest("session", null);
  app.decorateRequest("learn", null);
  app.addHook("preHandler", async (request) => {
    request.session = { user };
    request.learn = { language, enrollment };
    await Promise.resolve();
  });
  app.setErrorHandler(async (error, _request, reply) => {
    const { status, body } = toErrorReply(error);
    return reply.status(status).send(body);
  });
  await app.register(answerRoutes, { learnerItems, lexemes, reviews });
  return app;
};

const lexemeId = async (lemma: string) => {
  const lexeme = await ctx.db
    .collection(lexemesCollection)
    .findOne({ language: "es-ES", lemma });
  if (lexeme === null) throw new Error(`no lexeme ${lemma}`);
  return lexeme._id;
};

const eventCount = (user: UserDocument) =>
  ctx.db
    .collection(reviewsCollection)
    .countDocuments({ "meta.userId": user._id });

describe("answer writes when the review event fails", () => {
  it("restores the rated card and writes no event", async () => {
    const user = await enrolledUser("answers-existing@parlot.test");
    const casa = await lexemeId("casa");
    const working = await answerApp(user, realReviews);
    const first = await working.inject({
      method: "POST",
      url: reviewsPath("es-ES"),
      payload: { lexemeId: casa.toHexString(), rating: "good", latencyMs: 10 },
    });
    expect(first.statusCode).toBe(200);
    await working.close();
    const [before] = await learnerItems.findByLexemeIds(user._id, "es-ES", [
      casa,
    ]);
    if (before === undefined) throw new Error("expected an item");

    const failing = await answerApp(user, failingReviews);
    const response = await failing.inject({
      method: "POST",
      url: reviewsPath("es-ES"),
      payload: {
        itemId: before._id.toHexString(),
        rating: "again",
        latencyMs: 10,
      },
    });
    await failing.close();

    expect(response.statusCode).toBe(500);
    expect(apiErrorSchema.parse(response.json()).code).toBe("internal_error");
    expect(
      (await learnerItems.findById(user._id, "es-ES", before._id))?.fsrs,
    ).toStrictEqual(before.fsrs);
    expect(await eventCount(user)).toBe(1);
  });

  it("leaves a new card unrated", async () => {
    const user = await enrolledUser("answers-new@parlot.test");
    const tener = await lexemeId("tener");
    const failing = await answerApp(user, failingReviews);
    const response = await failing.inject({
      method: "POST",
      url: reviewsPath("es-ES"),
      payload: { lexemeId: tener.toHexString(), rating: "good", latencyMs: 10 },
    });
    await failing.close();

    expect(response.statusCode).toBe(500);
    const [item] = await learnerItems.findByLexemeIds(user._id, "es-ES", [
      tener,
    ]);
    expect(item?.fsrs).toMatchObject({ reps: 0, state: 0 });
    expect(item?.fsrs.last_review).toBeUndefined();
    expect(await eventCount(user)).toBe(0);
  });
});
