/* eslint-disable @typescript-eslint/no-deprecated --
 * ts-fsrs 6 marks its synchronous scheduler API as legacy in favour of the
 * asynchronous `DefaultScheduler`, which defaults to FSRS-7 with a different
 * card shape. The legacy scheduler runs FSRS-6 with default parameters and
 * produces exactly the card shape stored in `learnerItems.fsrs`, so this
 * adapter is the one place that uses it.
 */
import { createEmptyCard, fsrs, Rating as FsrsRating, State } from "ts-fsrs";
import type { Card, CardInput, Grade } from "ts-fsrs";

/** Self-ratings for a review, and the targets of the verdict table. */
export const ratings = ["again", "hard", "good", "easy"] as const;

export type Rating = (typeof ratings)[number];

/**
 * A serializable spaced-repetition card, the exact shape stored as
 * `learnerItems.fsrs`. `state` is 0 new, 1 learning, 2 review, 3 relearning.
 * A card that has never been reviewed has no `last_review`.
 */
export interface EngineCard {
  readonly due: Date;
  readonly stability: number;
  readonly difficulty: number;
  readonly scheduled_days: number;
  readonly learning_steps: number;
  readonly reps: number;
  readonly lapses: number;
  readonly state: number;
  readonly last_review?: Date;
}

const scheduler = fsrs();

const gradeFor: Readonly<Record<Rating, Grade>> = {
  again: FsrsRating.Again,
  hard: FsrsRating.Hard,
  good: FsrsRating.Good,
  easy: FsrsRating.Easy,
};

const toEngineCard = (card: Card): EngineCard => ({
  due: card.due,
  stability: card.stability,
  difficulty: card.difficulty,
  scheduled_days: card.scheduled_days,
  learning_steps: card.learning_steps,
  reps: card.reps,
  lapses: card.lapses,
  state: card.state,
  ...(card.last_review === undefined ? {} : { last_review: card.last_review }),
});

const states: readonly State[] = [
  State.New,
  State.Learning,
  State.Review,
  State.Relearning,
];

const toCardInput = (card: EngineCard): CardInput => {
  const state = states[card.state];
  if (state === undefined) {
    // Stored cards are schema-checked to states 0 to 3; anything else is a bug.
    throw new RangeError(`Unknown card state ${String(card.state)}`);
  }
  return {
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state,
    last_review: card.last_review ?? null,
  };
};

/** A card that has never been reviewed, due at `now`. */
export const newCard = (now: Date): EngineCard =>
  toEngineCard(createEmptyCard(now));

/** The card after the learner rates it at `now`. The input is not changed. */
export const applyRating = (
  card: EngineCard,
  rating: Rating,
  now: Date,
): EngineCard =>
  toEngineCard(scheduler.next(toCardInput(card), now, gradeFor[rating]).card);

/** Probability, from 0 to 1, that the learner recalls the card at `now`. */
export const retrievability = (card: EngineCard, now: Date): number =>
  scheduler.retrievability(toCardInput(card), now);
