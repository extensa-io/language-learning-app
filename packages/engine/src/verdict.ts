import type { Rating } from "./fsrs.ts";

/** Grading verdicts for an answer. */
export const verdicts = ["correct", "minor_error", "wrong"] as const;

export type Verdict = (typeof verdicts)[number];

/** The fixed verdict table. `easy` is only ever self-rated. */
export const verdictRatings: Readonly<Record<Verdict, Rating>> = {
  correct: "good",
  minor_error: "hard",
  wrong: "again",
};

export const verdictToRating = (verdict: Verdict): Rating =>
  verdictRatings[verdict];
