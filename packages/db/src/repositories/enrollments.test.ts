import { ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createEnrollmentsRepository } from "./enrollments.ts";
import { createTestDb } from "./phase2-test-support.ts";

const ctx = createTestDb("db_enrollments");
const enrollments = createEnrollmentsRepository(ctx.db);
const spanishB1 = {
  language: "es-ES",
  level: "B1",
  path: "reader",
  baselineRank: 2000,
} as const;

beforeAll(ctx.setUp);
afterAll(ctx.tearDown);

describe("enrollments repository", () => {
  it("creates an enrollment with the default daily new limit", async () => {
    const userId = new ObjectId();
    const result = await enrollments.create(userId, spanishB1);
    expect(result.ok).toBe(true);
    expect(await enrollments.find(userId, "es-ES")).toMatchObject({
      ...spanishB1,
      userId,
      dailyNewLimit: 10,
      placementCompletedAt: null,
    });
  });

  it("returns conflict for a second enrollment in the same language", async () => {
    const userId = new ObjectId();
    await enrollments.create(userId, spanishB1);
    expect(
      await enrollments.create(userId, { ...spanishB1, level: "A1" }),
    ).toStrictEqual({ ok: false, error: "conflict" });
    expect((await enrollments.find(userId, "es-ES"))?.level).toBe("B1");
  });

  it("isolates two users", async () => {
    const lea = new ObjectId();
    const bruno = new ObjectId();
    await enrollments.create(lea, spanishB1);

    expect(await enrollments.find(bruno, "es-ES")).toBeNull();
    expect(await enrollments.list(bruno)).toStrictEqual([]);
    expect((await enrollments.create(bruno, spanishB1)).ok).toBe(true);
    expect(await enrollments.list(lea)).toHaveLength(1);
    expect((await enrollments.list(lea))[0]?.userId).toStrictEqual(lea);
  });
});
