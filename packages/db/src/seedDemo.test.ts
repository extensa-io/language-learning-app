import { createHash } from "node:crypto";
import { ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { importLexicon } from "./lexicon.ts";
import { createArticlesRepository } from "./repositories/articles.ts";
import { createEnrollmentsRepository } from "./repositories/enrollments.ts";
import { createLearnerItemsRepository } from "./repositories/learnerItems.ts";
import { createReviewsRepository } from "./repositories/reviews.ts";
import { createUsersRepository } from "./repositories/users.ts";
import { createTestDb, newCard } from "./repositories/phase2-test-support.ts";
import type { FsrsCard } from "./schemas/learnerItems.ts";
import {
  demoArticles,
  demoItems,
  demoLearnerEmail,
  parseSeedDemoEnv,
  seedDemoLearner,
  type SeedDemoDeps,
} from "./seedDemo.ts";

const ctx = createTestDb("db_seed_demo");
const users = createUsersRepository(ctx.db);
const articles = createArticlesRepository(ctx.db);
const now = new Date("2026-12-16T12:00:00.000Z");

/** Stand-ins for the server pieces: articles stored directly, cards counted. */
const deps: SeedDemoDeps = {
  hashPassword: () => Promise.resolve("argon2id-test-hash"),
  ingestArticle: async (userId, article) => {
    const contentHash = createHash("sha256")
      .update(`${article.language}\n${article.text}`)
      .digest("hex");
    if ((await articles.findByHash(userId, contentHash)) !== null) return;
    await articles.create(userId, {
      language: article.language,
      source: "text",
      url: null,
      title: article.title,
      text: article.text,
      contentHash,
    });
  },
  newCard: (at) => newCard(at),
  applyRating: (card: FsrsCard, _rating, at): FsrsCard => ({
    ...card,
    reps: card.reps + 1,
    state: 2,
    last_review: at,
    due: new Date(at.getTime() + 86_400_000),
  }),
  now: () => now,
};

/** Every document of one user across the user-owned collections, for comparison. */
const snapshot = async (userId: ObjectId) => ({
  user: await ctx.db.collection("users").findOne({ _id: userId }),
  enrollments: await ctx.db
    .collection("enrollments")
    .find({ userId })
    .toArray(),
  items: await ctx.db
    .collection("learnerItems")
    .find({ userId })
    .sort({ _id: 1 })
    .toArray(),
  articles: await ctx.db
    .collection("articles")
    .find({ userId })
    .sort({ _id: 1 })
    .toArray(),
  reviews: await ctx.db
    .collection("reviews")
    .find({ "meta.userId": userId })
    .sort({ ts: 1, _id: 1 })
    .toArray(),
});

beforeAll(async () => {
  await ctx.setUp();
  await importLexicon(ctx.db, {
    language: "es-ES",
    entries: demoItems.map(({ lemma, pos }, index) => ({
      lemma,
      pos,
      rank: 2001 + index,
      cefrBand: "B2" as const,
    })),
  });
});
afterAll(ctx.tearDown);

describe("seedDemoLearner", () => {
  it("creates the demo learner's enrollment, articles, items and review history, and touches no other user", async () => {
    const other = await users.create({
      email: "other.learner@parlot.test",
      displayName: "Other",
      passwordHash: "hash",
      role: "learner",
    });
    if (!other.ok) throw new Error("expected a user");
    const otherId = other.value._id;
    await createEnrollmentsRepository(ctx.db).create(otherId, {
      language: "es-ES",
      level: "A2",
      path: "beginner",
      baselineRank: 1000,
    });
    const [firstWord] = await ctx.db
      .collection("lexemes")
      .find()
      .limit(1)
      .toArray();
    if (firstWord === undefined) throw new Error("expected a lexeme");
    await createLearnerItemsRepository(ctx.db).createForLexeme(otherId, {
      language: "es-ES",
      lexemeId: firstWord._id,
      source: "review",
      fsrs: newCard(now),
    });
    await createReviewsRepository(ctx.db).record(otherId, {
      language: "es-ES",
      itemId: new ObjectId(),
      rating: "good",
      latencyMs: 100,
    });
    const otherBefore = await snapshot(otherId);

    const first = await seedDemoLearner(ctx.db, deps);

    const reviewedItems = demoItems.filter((item) => item.reviews.length > 0);
    expect(first).toStrictEqual({
      email: demoLearnerEmail,
      learnerCreated: true,
      enrollmentCreated: true,
      itemsCreated: demoItems.length,
      reviewsWritten: demoItems.reduce((n, item) => n + item.reviews.length, 0),
      missingLexemes: [],
    });
    const learner = await users.findByEmail(demoLearnerEmail);
    expect(learner).toMatchObject({ role: "learner", sharedKeyEnabled: true });
    if (learner === null) throw new Error("expected the learner");
    const seeded = await snapshot(learner._id);
    expect(seeded.enrollments).toMatchObject([
      { language: "es-ES", level: "B1", path: "reader", baselineRank: 2000 },
    ]);
    expect(seeded.articles.map((a): unknown => a["title"])).toStrictEqual(
      demoArticles.map((a) => a.title),
    );
    expect(seeded.items).toHaveLength(demoItems.length);
    expect(
      seeded.items.filter((item) => (item["fsrs"] as FsrsCard).reps > 0),
    ).toHaveLength(reviewedItems.length);
    const days = new Set(
      seeded.reviews.map((r) => (r["ts"] as Date).toISOString().slice(0, 10)),
    );
    expect(days.size).toBe(6);
    expect(await snapshot(otherId)).toStrictEqual(otherBefore);
  });

  it("creates nothing and changes nothing on a second run", async () => {
    await seedDemoLearner(ctx.db, deps);
    const learner = await users.findByEmail(demoLearnerEmail);
    if (learner === null) throw new Error("expected the learner");
    const before = await snapshot(learner._id);
    let hashed = false;

    const second = await seedDemoLearner(ctx.db, {
      ...deps,
      hashPassword: () => {
        hashed = true;
        return Promise.resolve("unused");
      },
    });

    expect(second).toStrictEqual({
      email: demoLearnerEmail,
      learnerCreated: false,
      enrollmentCreated: false,
      itemsCreated: 0,
      reviewsWritten: 0,
      missingLexemes: [],
    });
    expect(hashed).toBe(false);
    expect(await snapshot(learner._id)).toStrictEqual(before);
  });

  it("stores only the project's own text, as pasted text without a URL", async () => {
    await seedDemoLearner(ctx.db, deps);
    const learner = await users.findByEmail(demoLearnerEmail);
    if (learner === null) throw new Error("expected the learner");
    const stored = await ctx.db
      .collection("articles")
      .find({ userId: learner._id })
      .toArray();
    expect(
      stored.map((a): unknown[] => [a["source"], a["url"], a["text"]]),
    ).toStrictEqual(demoArticles.map((a) => ["text", null, a.text]));
    for (const article of demoArticles)
      expect(article.text.split(/\s+/).length).toBeGreaterThanOrEqual(150);
  });
});

describe("parseSeedDemoEnv", () => {
  it("accepts a complete environment", () => {
    expect(
      parseSeedDemoEnv({
        MONGODB_URI: "mongodb://localhost:27017",
        MONGODB_DB: "parlot_test",
        LEMMATIZER_URL: "http://localhost:8001",
        LEMMATIZER_TOKEN: "0123456789abcdef0123",
      }).ok,
    ).toBe(true);
  });

  it("names missing or invalid variables without their values", () => {
    const result = parseSeedDemoEnv({
      MONGODB_URI: "mongodb://localhost:27017",
      MONGODB_DB: "parlot_test",
      LEMMATIZER_URL: "not a url",
      LEMMATIZER_TOKEN: "short-secret",
    });
    expect(result).toStrictEqual({
      ok: false,
      error: ["LEMMATIZER_URL", "LEMMATIZER_TOKEN"],
    });
  });
});

describe("seedDemoLearner when ingestion fails", () => {
  it("reports the new learner before ingestion and does not report it again on a rerun", async () => {
    const failing = createTestDb("db_seed_demo_failing");
    await failing.setUp();
    try {
      const events: string[] = [];
      const failingDeps: SeedDemoDeps = {
        ...deps,
        onLearnerCreated: () => events.push("learner created"),
        ingestArticle: () => {
          events.push("ingest");
          return Promise.reject(new Error("lemmatizer unreachable"));
        },
      };
      await expect(seedDemoLearner(failing.db, failingDeps)).rejects.toThrow(
        "lemmatizer unreachable",
      );
      expect(events).toStrictEqual(["learner created", "ingest"]);

      // The account exists; a rerun keeps it and never reports a new password.
      events.length = 0;
      await expect(seedDemoLearner(failing.db, failingDeps)).rejects.toThrow();
      expect(events).toStrictEqual(["ingest"]);
    } finally {
      await failing.db.dropDatabase();
    }
  });
});
