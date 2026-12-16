import { describe, expect, it } from "vitest";
import {
  applyRating,
  newCard,
  ratings,
  retrievability,
  type EngineCard,
} from "./fsrs.ts";

const now = new Date("2026-01-01T00:00:00.000Z");
const days = (count: number): Date =>
  new Date(now.getTime() + count * 24 * 60 * 60 * 1000);

/** A card graduated to review state by rating it good twice. */
const reviewCard = (): EngineCard => {
  const learning = applyRating(newCard(now), "good", now);
  return applyRating(learning, "good", learning.due);
};

describe("newCard", () => {
  it("is new, due now, never reviewed and has no last_review key", () => {
    const card = newCard(now);
    expect(card).toStrictEqual({
      due: now,
      stability: 0,
      difficulty: 0,
      scheduled_days: 0,
      learning_steps: 0,
      reps: 0,
      lapses: 0,
      state: 0,
    });
    expect("last_review" in card).toBe(false);
  });

  it("has zero retrievability", () => {
    expect(retrievability(newCard(now), now)).toBe(0);
  });
});

describe("applyRating", () => {
  it("records the review and counts it for every rating", () => {
    for (const rating of ratings) {
      const card = applyRating(newCard(now), rating, now);
      expect(card.reps).toBe(1);
      expect(card.last_review).toStrictEqual(now);
      expect(card.stability).toBeGreaterThan(0);
      expect(card.due.getTime()).toBeGreaterThanOrEqual(now.getTime());
    }
  });

  it("moves a new card to learning on again, hard and good, and to review on easy", () => {
    expect(applyRating(newCard(now), "again", now).state).toBe(1);
    expect(applyRating(newCard(now), "hard", now).state).toBe(1);
    expect(applyRating(newCard(now), "good", now).state).toBe(1);
    expect(applyRating(newCard(now), "easy", now).state).toBe(2);
  });

  it("orders first intervals again <= hard <= good < easy", () => {
    const due = Object.fromEntries(
      ratings.map((rating) => [
        rating,
        applyRating(newCard(now), rating, now).due.getTime(),
      ]),
    );
    expect(due["again"]).toBeLessThanOrEqual(due["hard"] ?? 0);
    expect(due["hard"]).toBeLessThanOrEqual(due["good"] ?? 0);
    expect(due["good"]).toBeLessThan(due["easy"] ?? 0);
  });

  it("graduates a learning card to review after a second good", () => {
    const card = reviewCard();
    expect(card.state).toBe(2);
    expect(card.reps).toBe(2);
    expect(card.scheduled_days).toBeGreaterThan(0);
  });

  it("counts a lapse and relearns when a review card is rated again", () => {
    const card = reviewCard();
    const lapsed = applyRating(card, "again", card.due);
    expect(lapsed.lapses).toBe(card.lapses + 1);
    expect(lapsed.state).toBe(3);
    expect(lapsed.stability).toBeLessThan(card.stability);
  });

  it("does not change the input card", () => {
    const card = newCard(now);
    const before = structuredClone(card);
    applyRating(card, "good", now);
    expect(card).toStrictEqual(before);
  });
});

describe("retrievability", () => {
  it("decays monotonically after a review, staying within 0 and 1", () => {
    const card = reviewCard();
    const reviewedAt = card.last_review ?? now;
    let previous = Number.POSITIVE_INFINITY;
    for (const offset of [0, 1, 2, 5, 10, 30, 90, 365]) {
      const value = retrievability(
        card,
        new Date(reviewedAt.getTime() + offset * 24 * 60 * 60 * 1000),
      );
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
      expect(value).toBeLessThan(previous);
      previous = value;
    }
  });

  it("is lower for a card rated again than for the same card rated easy", () => {
    const card = reviewCard();
    const later = days(60);
    expect(
      retrievability(applyRating(card, "again", card.due), later),
    ).toBeLessThan(retrievability(applyRating(card, "easy", card.due), later));
  });
});

describe("stored card input", () => {
  it("rejects a card state outside 0 to 3", () => {
    expect(() =>
      applyRating({ ...newCard(now), state: 4 }, "good", now),
    ).toThrow(RangeError);
  });

  it("round-trips a reviewed card through a plain copy", () => {
    const card = reviewCard();
    const copy: EngineCard = structuredClone(card);
    expect(applyRating(copy, "good", copy.due)).toStrictEqual(
      applyRating(card, "good", card.due),
    );
  });
});
