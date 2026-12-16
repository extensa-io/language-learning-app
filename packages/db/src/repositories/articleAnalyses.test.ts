import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createArticleAnalysesRepository } from "./articleAnalyses.ts";
import { createTestDb } from "./phase2-test-support.ts";

const ctx = createTestDb("db_analyses");
const analyses = createArticleAnalysesRepository(ctx.db);

beforeAll(ctx.setUp);
afterAll(ctx.tearDown);

const analysis = (hash: string) => ({
  _id: hash,
  language: "es-ES",
  tokens: [
    { start: 0, end: 4, lemma: "casa", pos: "NOUN" as const, isAlpha: true },
  ],
  sentences: [{ start: 0, end: 4 }],
  lemmaCounts: [{ lemma: "casa", pos: "NOUN" as const, count: 1 }],
  wordCount: 1,
  createdAt: new Date(),
});

describe("article analyses repository", () => {
  it("finds analyses by content hash in one query", async () => {
    const a = "a".repeat(64);
    const b = "b".repeat(64);
    await analyses.saveIfAbsent(analysis(a));
    await analyses.saveIfAbsent(analysis(b));
    const found = await analyses.findByIds([a, b, "c".repeat(64)]);
    expect(found.map((doc) => doc._id).sort()).toStrictEqual([a, b]);
    expect(await analyses.findByIds([])).toStrictEqual([]);
  });
});
