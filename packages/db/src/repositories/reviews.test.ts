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

describe("review counts per UTC day", () => {
  const record = (userId: ObjectId, ts: string, language = "es-ES") =>
    reviews.record(userId, {
      language,
      itemId: new ObjectId(),
      rating: "good",
      latencyMs: 1000,
      ts: new Date(ts),
    });

  it("groups by UTC calendar day within the range", async () => {
    const userId = new ObjectId();
    await record(userId, "2026-12-13T23:59:59.000Z");
    await record(userId, "2026-12-14T00:00:00.000Z");
    await record(userId, "2026-12-14T23:30:00.000Z");
    await record(userId, "2026-12-15T10:00:00.000Z");
    await record(userId, "2026-12-16T00:00:00.000Z");
    const counts = await reviews.countByUtcDay(
      userId,
      "es-ES",
      new Date("2026-12-14T00:00:00.000Z"),
      new Date("2026-12-16T00:00:00.000Z"),
    );
    expect(Object.fromEntries(counts)).toStrictEqual({
      "2026-12-14": 2,
      "2026-12-15": 1,
    });
  });

  it("isolates users and languages", async () => {
    const lea = new ObjectId();
    const bruno = new ObjectId();
    await record(lea, "2026-12-15T10:00:00.000Z");
    await record(lea, "2026-12-15T11:00:00.000Z", "fr-FR");
    await record(bruno, "2026-12-15T12:00:00.000Z");
    await record(bruno, "2026-12-15T13:00:00.000Z");
    await record(bruno, "2026-12-15T14:00:00.000Z");
    const range = [
      new Date("2026-12-15T00:00:00.000Z"),
      new Date("2026-12-16T00:00:00.000Z"),
    ] as const;
    expect(
      Object.fromEntries(await reviews.countByUtcDay(bruno, "es-ES", ...range)),
    ).toStrictEqual({ "2026-12-15": 3 });
    expect(
      Object.fromEntries(await reviews.countByUtcDay(lea, "es-ES", ...range)),
    ).toStrictEqual({ "2026-12-15": 1 });
    expect(
      Object.fromEntries(await reviews.countByUtcDay(lea, "fr-FR", ...range)),
    ).toStrictEqual({ "2026-12-15": 1 });
  });
});
