import { describe, expect, it } from "vitest";
import { applyRating, newCard, retrievability } from "./fsrs.ts";
import {
  ignoredPos,
  isIgnoredPos,
  knownRatio,
  knownRetrievability,
  lemmaStatus,
  tokenStatus,
  type StatusItem,
  type TokenStatus,
} from "./status.ts";

const now = new Date("2026-01-01T00:00:00.000Z");
const dayMs = 24 * 60 * 60 * 1000;

/** An item reviewed twice with good, so its retrievability starts near 1. */
const reviewedItem = (): StatusItem => {
  const learning = applyRating(newCard(now), "good", now);
  return { fsrs: applyRating(learning, "good", learning.due) };
};

/** The first day the item's retrievability drops below the known threshold. */
const firstForgottenDay = (item: StatusItem): Date => {
  const start = item.fsrs.last_review ?? now;
  for (let day = 0; day < 3650; day += 1) {
    const at = new Date(start.getTime() + day * dayMs);
    if (retrievability(item.fsrs, at) < knownRetrievability) {
      return at;
    }
  }
  throw new Error("retrievability never dropped below the threshold");
};

describe("lemmaStatus", () => {
  it("is known for an item at or above 0.85 retrievability", () => {
    const item = reviewedItem();
    const at = item.fsrs.last_review ?? now;
    expect(retrievability(item.fsrs, at)).toBeGreaterThanOrEqual(0.85);
    expect(lemmaStatus(item, 5_000, 0, at)).toBe("known");
  });

  it("becomes learning once retrievability falls below 0.85", () => {
    const item = reviewedItem();
    const forgotten = firstForgottenDay(item);
    const dayBefore = new Date(forgotten.getTime() - dayMs);
    expect(lemmaStatus(item, 5_000, 0, dayBefore)).toBe("known");
    expect(lemmaStatus(item, 5_000, 0, forgotten)).toBe("learning");
  });

  it("is learning for a new item that was never reviewed", () => {
    expect(lemmaStatus({ fsrs: newCard(now) }, 5_000, 0, now)).toBe("learning");
  });

  it("uses the item, not the baseline, when an item exists below the baseline", () => {
    expect(lemmaStatus({ fsrs: newCard(now) }, 10, 1_000, now)).toBe(
      "learning",
    );
  });

  it("is known without an item at or below the baseline rank", () => {
    expect(lemmaStatus(undefined, 1, 1_000, now)).toBe("known");
    expect(lemmaStatus(undefined, 1_000, 1_000, now)).toBe("known");
  });

  it("is unknown without an item above the baseline rank", () => {
    expect(lemmaStatus(undefined, 1_001, 1_000, now)).toBe("unknown");
  });

  it("treats nothing as known by baseline when the baseline is 0", () => {
    expect(lemmaStatus(undefined, 1, 0, now)).toBe("unknown");
  });

  it("is unknown for a lemma missing from the lexicon", () => {
    expect(lemmaStatus(undefined, undefined, 8_000, now)).toBe("unknown");
  });
});

describe("ignored parts of speech", () => {
  it("ignores proper nouns, numbers, punctuation, symbols, other and spaces", () => {
    expect([...ignoredPos]).toStrictEqual([
      "PROPN",
      "NUM",
      "PUNCT",
      "SYM",
      "X",
      "SPACE",
    ]);
    for (const pos of ignoredPos) {
      expect(isIgnoredPos(pos)).toBe(true);
    }
  });

  it("does not ignore content and function words", () => {
    for (const pos of ["NOUN", "VERB", "ADJ", "ADV", "DET", "ADP", "PRON"]) {
      expect(isIgnoredPos(pos)).toBe(false);
    }
  });

  it("marks ignored tokens even when they have an item or a low rank", () => {
    expect(tokenStatus("PROPN", reviewedItem(), 1, 8_000, now)).toBe("ignored");
    expect(tokenStatus("NUM", undefined, 1, 8_000, now)).toBe("ignored");
  });

  it("uses the lemma status for other tokens", () => {
    expect(tokenStatus("NOUN", undefined, 10, 1_000, now)).toBe("known");
    expect(tokenStatus("VERB", undefined, 5_000, 1_000, now)).toBe("unknown");
    expect(tokenStatus("ADJ", { fsrs: newCard(now) }, 5_000, 0, now)).toBe(
      "learning",
    );
  });
});

describe("knownRatio", () => {
  it("divides known tokens by non-ignored tokens", () => {
    const statuses: TokenStatus[] = [
      "known",
      "known",
      "known",
      "learning",
      "unknown",
      "ignored",
      "ignored",
    ];
    expect(knownRatio(statuses)).toBe(3 / 5);
  });

  it("counts learning and unknown tokens as not known", () => {
    expect(knownRatio(["learning", "unknown"])).toBe(0);
  });

  it("is 1 when every counted token is known", () => {
    expect(knownRatio(["known", "ignored", "known"])).toBe(1);
  });

  it("is 0 for no tokens or only ignored tokens", () => {
    expect(knownRatio([])).toBe(0);
    expect(knownRatio(["ignored", "ignored"])).toBe(0);
  });
});
