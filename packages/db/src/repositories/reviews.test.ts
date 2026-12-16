import { ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./phase2-test-support.ts";
import { createReviewsRepository } from "./reviews.ts";

const ctx = createTestDb("db_reviews");
const reviews = createReviewsRepository(ctx.db);
const since = new Date("2026-12-01T00:00:00.000Z");

beforeAll(ctx.setUp);
afterAll(ctx.tearDown);

describe("reviews repository", () => {
  it("writes one event into the time-series with the owner in meta", async () => {
    const userId = new ObjectId();
    const itemId = new ObjectId();
    const ts = new Date("2026-12-15T09:30:00.000Z");
    await reviews.record(userId, {
      language: "es-ES",
      itemId,
      rating: "good",
      latencyMs: 2400,
      ts,
    });
    expect(await reviews.listSince(userId, "es-ES", since)).toMatchObject([
      {
        ts,
        meta: { userId, language: "es-ES" },
        itemId,
        kind: "lexeme",
        rating: "good",
        latencyMs: 2400,
      },
    ]);
  });

  it("isolates two users and languages", async () => {
    const lea = new ObjectId();
    const bruno = new ObjectId();
    await reviews.record(lea, {
      language: "es-ES",
      itemId: new ObjectId(),
      rating: "again",
      latencyMs: 100,
    });
    expect(await reviews.listSince(bruno, "es-ES", since)).toStrictEqual([]);
    expect(await reviews.listSince(lea, "fr-FR", since)).toStrictEqual([]);
    expect(await reviews.listSince(lea, "es-ES", since)).toHaveLength(1);
  });
});
