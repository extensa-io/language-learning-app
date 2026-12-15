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

const enroll = () => post(enrollmentsPath, enrollmentCreateSpanishB1);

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

  it("serves the queue only for an enrolled language and honors the limit", async () => {
    expect((await send(reviewQueuePath("es-ES"))).status).toBe(404);
    await enroll();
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

  it("records an answer once, removes the card and updates progress", async () => {
    await enroll();
    const before = progressSummarySchema.parse(
      await (await send(progressPath("es-ES"))).json(),
    );

    const answered = await post(reviewsPath("es-ES"), {
      itemId: itemIdCasa,
      rating: "good",
      latencyMs: 900,
    });
    expect(answered.status).toBe(200);
    expect(reviewResultSchema.parse(await answered.json()).itemId).toBe(
      itemIdCasa,
    );
    expect(mockAnswers("learner")).toHaveLength(1);

    const again = await post(reviewsPath("es-ES"), {
      itemId: itemIdCasa,
      rating: "good",
      latencyMs: 900,
    });
    expect(again.status).toBe(404);

    const after = progressSummarySchema.parse(
      await (await send(progressPath("es-ES"))).json(),
    );
    expect(after.dueToday).toBe(before.dueToday - 1);
    expect(after.reviewsLast7Days[6]?.count).toBe(1);
  });

  it("moves a card from learning to known when rated easy, keeping the total", async () => {
    await enroll();
    const total = (p: { counts: { learning: number; known: number } }) =>
      p.counts.learning + p.counts.known;
    const before = progressSummarySchema.parse(
      await (await send(progressPath("es-ES"))).json(),
    );
    await post(reviewsPath("es-ES"), {
      itemId: itemIdCasa,
      rating: "easy",
      latencyMs: 1,
    });
    const after = progressSummarySchema.parse(
      await (await send(progressPath("es-ES"))).json(),
    );
    expect(total(after)).toBe(total(before));
    expect(after.counts.known).toBe(before.counts.known + 1);
  });

  it("creates an item for a new card answered by lexeme id", async () => {
    await enroll();
    const answered = await post(reviewsPath("es-ES"), {
      lexemeId: lexemeIdTener,
      rating: "easy",
      latencyMs: 500,
    });
    expect(reviewResultSchema.parse(await answered.json()).itemId).toMatch(
      /^[0-9a-f]{24}$/,
    );
  });

  it("rejects an answer that names both ids or neither", async () => {
    await enroll();
    expect(
      (
        await post(reviewsPath("es-ES"), {
          itemId: itemIdCasa,
          lexemeId: lexemeIdTener,
          rating: "good",
          latencyMs: 1,
        })
      ).status,
    ).toBe(400);
    expect(
      (await post(reviewsPath("es-ES"), { rating: "good", latencyMs: 1 }))
        .status,
    ).toBe(400);
  });

  it("reports seven days ending today and an empty queue", async () => {
    setMockEnrollments("learner", [
      {
        language: "es-ES",
        level: "B1",
        path: "reader",
        placementCompletedAt: null,
      },
    ]);
    setMockQueue("learner", []);
    const summary = progressSummarySchema.parse(
      await (await send(progressPath("es-ES"))).json(),
    );
    expect(summary.dueToday).toBe(0);
    expect(summary.reviewsLast7Days.at(-1)?.day).toBe(
      new Date().toISOString().slice(0, 10),
    );
  });
});
