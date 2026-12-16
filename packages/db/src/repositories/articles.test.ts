import { createHash } from "node:crypto";
import { ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { articleAnalysesCollection } from "../schemas/articleAnalyses.ts";
import { createArticleAnalysesRepository } from "./articleAnalyses.ts";
import { createArticlesRepository } from "./articles.ts";
import { createTestDb } from "./phase2-test-support.ts";

const ctx = createTestDb("db_articles");
const articles = createArticlesRepository(ctx.db);
const analyses = createArticleAnalysesRepository(ctx.db);

beforeAll(ctx.setUp);
afterAll(ctx.tearDown);

const hashOf = (text: string): string =>
  createHash("sha256").update(text).digest("hex");

const article = (text: string) => ({
  language: "es-ES",
  source: "text" as const,
  url: null,
  title: "Una reunión",
  text,
  contentHash: hashOf(text),
});

const analysisFor = (text: string) => ({
  _id: hashOf(text),
  language: "es-ES",
  tokens: [
    { start: 0, end: 4, lemma: "ayer", pos: "ADV" as const, isAlpha: true },
  ],
  sentences: [{ start: 0, end: text.length }],
  lemmaCounts: [{ lemma: "ayer", pos: "ADV" as const, count: 1 }],
  wordCount: 1,
  createdAt: new Date(),
});

describe("articles repository", () => {
  it("stores an article pointing at its analysis by content hash", async () => {
    const userId = new ObjectId();
    const result = await articles.create(userId, article("Ayer llovió."));
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.value.analysisId).toBe(result.value.contentHash);
  });

  it("dedupes the same text per owner", async () => {
    const userId = new ObjectId();
    const first = await articles.create(userId, article("Hoy hace sol."));
    const second = await articles.create(userId, article("Hoy hace sol."));
    expect(second.ok).toBe(false);
    if (first.ok && !second.ok)
      expect(second.existing._id).toStrictEqual(first.value._id);
  });

  it("lists newest first and deletes only the owner's article", async () => {
    const userId = new ObjectId();
    const older = await articles.create(userId, article("Primero."));
    const newer = await articles.create(userId, article("Segundo."));
    if (!older.ok || !newer.ok) throw new Error("expected new articles");
    const listed = await articles.listRecent(userId, "es-ES", 100);
    expect(listed.map((a) => a.text)).toStrictEqual(["Segundo.", "Primero."]);

    expect(
      await articles.remove(new ObjectId(), "es-ES", older.value._id),
    ).toBe(false);
    expect(await articles.remove(userId, "es-ES", older.value._id)).toBe(true);
    expect(await articles.remove(userId, "es-ES", older.value._id)).toBe(false);
  });

  it("isolates two users, who share one analysis but own separate articles", async () => {
    const lea = new ObjectId();
    const bruno = new ObjectId();
    const text = "La reunión fue larga.";
    const leaArticle = await articles.create(lea, article(text));
    const brunoArticle = await articles.create(bruno, article(text));
    if (!leaArticle.ok || !brunoArticle.ok)
      throw new Error("expected two new articles");
    expect(leaArticle.value._id).not.toStrictEqual(brunoArticle.value._id);

    expect(
      await articles.findById(bruno, "es-ES", leaArticle.value._id),
    ).toBeNull();
    expect(await articles.findByHash(bruno, hashOf("Ayer llovió."))).toBeNull();
    expect(
      (await articles.listRecent(bruno, "es-ES", 100)).map((a) => a.userId),
    ).toStrictEqual([bruno]);

    await analyses.saveIfAbsent(analysisFor(text));
    await analyses.saveIfAbsent(analysisFor(text));
    expect(
      await ctx.db
        .collection<{ _id: string }>(articleAnalysesCollection)
        .countDocuments({ _id: hashOf(text) }),
    ).toBe(1);
  });

  it("keeps the first stored analysis and holds no user data", async () => {
    const text = "El tren llega tarde.";
    const stored = await analyses.saveIfAbsent(analysisFor(text));
    const again = await analyses.saveIfAbsent({
      ...analysisFor(text),
      wordCount: 99,
    });
    expect(again.wordCount).toBe(stored.wordCount);
    const raw = await analyses.findById(hashOf(text));
    expect(JSON.stringify(raw)).not.toContain("userId");
  });
});
