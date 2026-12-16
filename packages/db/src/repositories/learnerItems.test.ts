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

describe("learner item queries for reviews and progress", () => {
  const at = (iso: string) => new Date(iso);
  const createDue = async (
    userId: ObjectId,
    due: Date,
    source: "review" | "article" = "review",
    language = "es-ES",
  ) => {
    const created = await items.createForLexeme(userId, {
      language,
      lexemeId: new ObjectId(),
      source,
      fsrs: newCard(due),
    });
    if (!created.ok) throw new Error("expected a new item");
    return created.value;
  };

  it("lists due items by due time then id, up to the limit", async () => {
    const userId = new ObjectId();
    const now = at("2026-12-15T12:00:00.000Z");
    const later = await createDue(userId, at("2026-12-15T11:00:00.000Z"));
    const earlier = await createDue(userId, at("2026-12-15T08:00:00.000Z"));
    const tieA = await createDue(userId, at("2026-12-15T10:00:00.000Z"));
    const tieB = await createDue(userId, at("2026-12-15T10:00:00.000Z"));
    await createDue(userId, at("2026-12-15T13:00:00.000Z"));

    const due = await items.listDue(userId, "es-ES", now, 10);
    const [first, second] = [tieA, tieB].sort((a, b) =>
      a._id.toHexString().localeCompare(b._id.toHexString()),
    );
    expect(due.map((item) => item._id)).toStrictEqual([
      earlier._id,
      first?._id,
      second?._id,
      later._id,
    ]);
    expect(await items.listDue(userId, "es-ES", now, 2)).toHaveLength(2);
    expect(await items.listDue(userId, "es-ES", now, 0)).toStrictEqual([]);
  });

  it("counts due items by a time", async () => {
    const userId = new ObjectId();
    await createDue(userId, at("2026-12-15T08:00:00.000Z"));
    await createDue(userId, at("2026-12-15T23:00:00.000Z"));
    await createDue(userId, at("2026-12-16T01:00:00.000Z"));
    expect(
      await items.countDueBy(userId, "es-ES", at("2026-12-15T23:59:59.999Z")),
    ).toBe(2);
  });

  it("counts items created since a time for one source", async () => {
    const userId = new ObjectId();
    const before = new Date(Date.now() - 1000);
    await createDue(userId, at("2026-12-15T08:00:00.000Z"), "review");
    await createDue(userId, at("2026-12-15T08:00:00.000Z"), "article");
    expect(
      await items.countCreatedSince(userId, "es-ES", "review", before),
    ).toBe(1);
    expect(
      await items.countCreatedSince(
        userId,
        "es-ES",
        "review",
        new Date(Date.now() + 60_000),
      ),
    ).toBe(0);
  });

  it("lists lexeme ids and items for one user and language", async () => {
    const userId = new ObjectId();
    const one = await createDue(userId, at("2026-12-15T08:00:00.000Z"));
    const two = await createDue(userId, at("2026-12-15T09:00:00.000Z"));
    await createDue(userId, at("2026-12-15T09:00:00.000Z"), "review", "fr-FR");
    const ids = (await items.lexemeIds(userId, "es-ES")).map((id) =>
      id.toHexString(),
    );
    expect(ids.sort()).toStrictEqual(
      [one.itemId, two.itemId].map((id) => id.toHexString()).sort(),
    );
    expect(await items.listLexemeItems(userId, "es-ES")).toHaveLength(2);
  });

  it("isolates two users in every query", async () => {
    const lea = new ObjectId();
    const bruno = new ObjectId();
    const now = at("2026-12-15T12:00:00.000Z");
    await createDue(lea, at("2026-12-15T08:00:00.000Z"));
    expect(await items.listDue(bruno, "es-ES", now, 10)).toStrictEqual([]);
    expect(await items.countDueBy(bruno, "es-ES", now)).toBe(0);
    expect(
      await items.countCreatedSince(bruno, "es-ES", "review", new Date(0)),
    ).toBe(0);
    expect(await items.lexemeIds(bruno, "es-ES")).toStrictEqual([]);
    expect(await items.listLexemeItems(bruno, "es-ES")).toStrictEqual([]);
    expect(await items.listDue(lea, "es-ES", now, 10)).toHaveLength(1);
  });
});

describe("restoreCard", () => {
  const reviewed = {
    ...newCard(new Date("2026-12-18T09:00:00.000Z")),
    reps: 1,
    state: 1,
    last_review: new Date("2026-12-15T09:00:00.000Z"),
  };

  it("puts back the earlier card only while the item is unchanged", async () => {
    const lea = new ObjectId();
    const created = await create(lea, new ObjectId());
    if (!created.ok) throw new Error("expected a new item");
    const updated = await items.updateCard(lea, created.value._id, reviewed);
    if (updated === null) throw new Error("expected an update");

    expect(
      await items.restoreCard(
        lea,
        created.value._id,
        created.value.fsrs,
        updated.updatedAt,
      ),
    ).toBe(true);
    const [restored] = await items.findByLexemeIds(lea, "es-ES", [
      created.value.itemId,
    ]);
    expect(restored?.fsrs).toStrictEqual(newCard());

    // A later write changed the item: the stale restore does nothing.
    const later = await items.updateCard(lea, created.value._id, reviewed);
    expect(
      await items.restoreCard(
        lea,
        created.value._id,
        created.value.fsrs,
        updated.updatedAt,
      ),
    ).toBe(false);
    expect(
      (await items.findById(lea, "es-ES", created.value._id))?.fsrs,
    ).toStrictEqual(later?.fsrs);
  });

  it("never restores another user's item", async () => {
    const lea = new ObjectId();
    const created = await create(lea, new ObjectId());
    if (!created.ok) throw new Error("expected a new item");
    expect(
      await items.restoreCard(
        new ObjectId(),
        created.value._id,
        reviewed,
        created.value.updatedAt,
      ),
    ).toBe(false);
    expect(
      (await items.findById(lea, "es-ES", created.value._id))?.fsrs,
    ).toStrictEqual(newCard());
  });
});
