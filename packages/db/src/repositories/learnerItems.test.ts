import { ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLearnerItemsRepository } from "./learnerItems.ts";
import { createTestDb, newCard } from "./phase2-test-support.ts";

const ctx = createTestDb("db_learneritems");
const items = createLearnerItemsRepository(ctx.db);

beforeAll(ctx.setUp);
afterAll(ctx.tearDown);

const create = (userId: ObjectId, lexemeId: ObjectId) =>
  items.createForLexeme(userId, {
    language: "es-ES",
    lexemeId,
    source: "article",
    fsrs: newCard(),
  });

describe("learner items repository", () => {
  it("creates an item for a lexeme and finds it by lexeme id", async () => {
    const userId = new ObjectId();
    const lexemeId = new ObjectId();
    const created = await create(userId, lexemeId);
    expect(created.ok).toBe(true);
    const found = await items.findByLexemeIds(userId, "es-ES", [lexemeId]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      kind: "lexeme",
      itemId: lexemeId,
      source: "article",
    });
  });

  it("stores a new ts-fsrs card whose last_review is undefined", async () => {
    const userId = new ObjectId();
    const lexemeId = new ObjectId();
    const created = await items.createForLexeme(userId, {
      language: "es-ES",
      lexemeId,
      source: "review",
      fsrs: { ...newCard(), last_review: undefined },
    });
    expect(created.ok).toBe(true);
    const [found] = await items.findByLexemeIds(userId, "es-ES", [lexemeId]);
    expect(found?.fsrs).toStrictEqual(newCard());
    if (!created.ok) return;
    const updated = await items.updateCard(userId, created.value._id, {
      ...newCard(),
      last_review: undefined,
    });
    expect(updated?.fsrs).toStrictEqual(newCard());
  });

  it("returns the existing item on a duplicate create", async () => {
    const userId = new ObjectId();
    const lexemeId = new ObjectId();
    const first = await create(userId, lexemeId);
    const second = await create(userId, lexemeId);
    expect(second.ok).toBe(false);
    if (first.ok && !second.ok)
      expect(second.existing._id).toStrictEqual(first.value._id);
  });

  it("updates the card state of the owner's item only", async () => {
    const lea = new ObjectId();
    const bruno = new ObjectId();
    const created = await create(lea, new ObjectId());
    if (!created.ok) throw new Error("expected a new item");
    const reviewed = {
      ...newCard(new Date("2026-12-18T09:00:00.000Z")),
      reps: 1,
      state: 2,
      last_review: new Date("2026-12-15T09:00:00.000Z"),
    };

    expect(
      await items.updateCard(bruno, created.value._id, reviewed),
    ).toBeNull();
    const updated = await items.updateCard(lea, created.value._id, reviewed);
    expect(updated?.fsrs).toStrictEqual(reviewed);
  });

  it("isolates two users", async () => {
    const lea = new ObjectId();
    const bruno = new ObjectId();
    const lexemeId = new ObjectId();
    const leaItem = await create(lea, lexemeId);
    if (!leaItem.ok) throw new Error("expected a new item");

    expect(
      await items.findByLexemeIds(bruno, "es-ES", [lexemeId]),
    ).toStrictEqual([]);
    expect(await items.findById(bruno, "es-ES", leaItem.value._id)).toBeNull();
    // The same lexeme is a separate item for each user.
    expect((await create(bruno, lexemeId)).ok).toBe(true);
    expect(await items.findByLexemeIds(lea, "es-ES", [lexemeId])).toHaveLength(
      1,
    );
  });

  it("scopes lookups to the language", async () => {
    const userId = new ObjectId();
    const lexemeId = new ObjectId();
    const created = await create(userId, lexemeId);
    if (!created.ok) throw new Error("expected a new item");
    expect(await items.findById(userId, "fr-FR", created.value._id)).toBeNull();
    expect(
      await items.findByLexemeIds(userId, "fr-FR", [lexemeId]),
    ).toStrictEqual([]);
  });
});
