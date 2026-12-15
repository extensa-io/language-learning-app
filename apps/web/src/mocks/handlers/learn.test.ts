import {
  apiErrorSchema,
  enrollmentListResponseSchema,
  enrollmentSchema,
  enrollmentsPath,
  languageListResponseSchema,
  languagesPath,
  progressPath,
  progressSummarySchema,
  reviewQueuePath,
  reviewQueueSchema,
  reviewResultSchema,
  reviewsPath,
} from "@parlot/contracts";
import {
  enrollmentCreateSpanishB1,
  enrollmentListSpanishB1,
  itemIdCasa,
  lexemeIdTener,
} from "@parlot/contracts/fixtures";
import { describe, expect, it } from "vitest";
import { mockAnswers, setMockEnrollments, setMockQueue } from "../learn-store";
import { setMockSession } from "../session-store";

function send(path: string, init?: RequestInit): Promise<Response> {
  return fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json" },
  });
}

const post = (path: string, body: unknown) =>
  send(path, { method: "POST", body: JSON.stringify(body) });

/** Enrolls through the API: a new learner with no items. */
const enroll = () => post(enrollmentsPath, enrollmentCreateSpanishB1);

/** A learner who already has items, including the fixture's due cards. */
const returningLearner = () => {
  setMockEnrollments("learner", [...enrollmentListSpanishB1.enrollments]);
};

const progress = async () =>
  progressSummarySchema.parse(await (await send(progressPath("es-ES"))).json());

describe("learn mock handlers", () => {
  it("lists languages for a signed-in user only", async () => {
    const list = await send(languagesPath);
    expect(
      languageListResponseSchema.parse(await list.json()).languages,
    ).toHaveLength(1);
    setMockSession(null);
    expect((await send(languagesPath)).status).toBe(401);
  });

  it("enrolls once, then answers conflict", async () => {
    const empty = await send(enrollmentsPath);
    expect(
      enrollmentListResponseSchema.parse(await empty.json()).enrollments,
    ).toEqual([]);

    const created = await enroll();
    expect(created.status).toBe(201);
    expect(enrollmentSchema.parse(await created.json())).toMatchObject({
      language: "es-ES",
      level: "B1",
      path: "reader",
      placementCompletedAt: null,
    });

    const again = await enroll();
    expect(again.status).toBe(409);
    expect(apiErrorSchema.parse(await again.json()).code).toBe("conflict");
  });

  it("derives the beginner path from an early level", async () => {
    const created = await post(enrollmentsPath, {
      language: "es-ES",
      level: "A2",
    });
    expect(enrollmentSchema.parse(await created.json()).path).toBe("beginner");
  });

  it("rejects a bad body and an unknown language", async () => {
    expect((await post(enrollmentsPath, { language: "es-ES" })).status).toBe(
      400,
    );
    expect(
      (await post(enrollmentsPath, { language: "fr-FR", level: "A1" })).status,
    ).toBe(404);
  });

  it("keeps each account's learning separate", async () => {
    await enroll();
    setMockSession("admin");
    const other = await send(enrollmentsPath);
    expect(
      enrollmentListResponseSchema.parse(await other.json()).enrollments,
    ).toEqual([]);
    expect((await send(reviewQueuePath("es-ES"))).status).toBe(404);
    expect((await send(progressPath("es-ES"))).status).toBe(404);
  });

  it("starts a new enrollment with zero counts, nothing due and new words", async () => {
    await enroll();
    const summary = await progress();
    expect(summary.counts).toEqual({ learning: 0, known: 0 });
    expect(summary.dueToday).toBe(0);
    expect(summary.estimatedKnownWords).toBe(0);
    expect(summary.reviewsLast7Days.every((day) => day.count === 0)).toBe(true);
    const queue = reviewQueueSchema.parse(
      await (await send(reviewQueuePath("es-ES"))).json(),
    );
    expect(queue.cards.length).toBeGreaterThan(0);
    expect(queue.cards.every((c) => c.isNew && c.itemId === null)).toBe(true);
  });

  it("serves the queue only for an enrolled language and honors the limit", async () => {
    expect((await send(reviewQueuePath("es-ES"))).status).toBe(404);
    returningLearner();
    const full = reviewQueueSchema.parse(
      await (await send(reviewQueuePath("es-ES"))).json(),
    );
    expect(full.cards.map((c) => c.lemma)).toEqual(["casa", "correr", "tener"]);
    const one = reviewQueueSchema.parse(
      await (await send(`${reviewQueuePath("es-ES")}?limit=1`)).json(),
    );
    expect(one.cards).toHaveLength(1);
    expect((await send(`${reviewQueuePath("es-ES")}?limit=51`)).status).toBe(
      400,
    );
  });

  it("records every answer as a review, as the real route does", async () => {
    returningLearner();
    const before = await progress();
    const body = { itemId: itemIdCasa, rating: "good", latencyMs: 900 };

    const answered = await post(reviewsPath("es-ES"), body);
    expect(answered.status).toBe(200);
    expect(reviewResultSchema.parse(await answered.json()).itemId).toBe(
      itemIdCasa,
    );
    expect((await progress()).dueToday).toBe(before.dueToday - 1);

    // Not idempotent: another answer for the same item is another review.
    expect((await post(reviewsPath("es-ES"), body)).status).toBe(200);
    expect(mockAnswers("learner")).toHaveLength(2);
    expect((await progress()).reviewsLast7Days[6]?.count).toBe(2);

    const unknownItem = await post(reviewsPath("es-ES"), {
      ...body,
      itemId: "665f1c2ab3d4e5f6a7b8e777",
    });
    expect(unknownItem.status).toBe(404);
  });

  it("moves an item from learning to known when rated easy, once", async () => {
    returningLearner();
    const before = await progress();
    const body = { itemId: itemIdCasa, rating: "easy", latencyMs: 1 };
    await post(reviewsPath("es-ES"), body);
    const once = await progress();
    expect(once.counts.known).toBe(before.counts.known + 1);
    expect(once.counts.learning + once.counts.known).toBe(
      before.counts.learning + before.counts.known,
    );
    await post(reviewsPath("es-ES"), body);
    expect((await progress()).counts).toEqual(once.counts);
  });

  it("creates an item for a new card answered by lexeme id", async () => {
    await enroll();
    const answered = await post(reviewsPath("es-ES"), {
      lexemeId: lexemeIdTener,
      rating: "good",
      latencyMs: 500,
    });
    const { itemId } = reviewResultSchema.parse(await answered.json());
    expect(itemId).toMatch(/^[0-9a-f]{24}$/);
    expect((await progress()).counts.learning).toBe(1);
    // A second answer for the same word reuses its item.
    const again = await post(reviewsPath("es-ES"), {
      lexemeId: lexemeIdTener,
      rating: "good",
      latencyMs: 500,
    });
    expect(reviewResultSchema.parse(await again.json()).itemId).toBe(itemId);
  });

  it("rejects an answer that names both ids or neither", async () => {
    returningLearner();
    const both = await post(reviewsPath("es-ES"), {
      itemId: itemIdCasa,
      lexemeId: lexemeIdTener,
      rating: "good",
      latencyMs: 1,
    });
    expect(both.status).toBe(400);
    expect(
      (await post(reviewsPath("es-ES"), { rating: "good", latencyMs: 1 }))
        .status,
    ).toBe(400);
  });

  it("reports seven days ending today and an empty queue", async () => {
    returningLearner();
    setMockQueue("learner", []);
    const summary = await progress();
    expect(summary.dueToday).toBe(0);
    expect(summary.reviewsLast7Days.at(-1)?.day).toBe(
      new Date().toISOString().slice(0, 10),
    );
  });
});
