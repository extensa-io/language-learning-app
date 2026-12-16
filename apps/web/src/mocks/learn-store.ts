import {
  type CefrLevel,
  type Enrollment,
  type ProgressSummary,
  type Rating,
  type ReviewAnswer,
  type ReviewCard,
} from "@parlot/contracts";
import { reviewQueue } from "@parlot/contracts/fixtures";
import type { MockUserKey } from "./fixtures/auth";

/** The only language the hackathon cut enables. */
export const mockLanguages = [
  { code: "es-ES", name: "Spanish", nativeName: "Español" },
] as const;

type MockLearning = {
  enrollments: Enrollment[];
  /** Cards still waiting in the queue, in queue order. */
  queue: ReviewCard[];
  /** Every answer received, in order, for tests to inspect. */
  answers: ReviewAnswer[];
  /** Existing learner items by id. They stay after their card leaves the queue. */
  itemLexemes: Map<string, string>;
  /** Item id by lexeme id, so a word answered again reuses its item. */
  lexemeItems: Map<string, string>;
  /** Lexemes the mock knows, so a new card can be answered by lexeme id. */
  lexicon: Set<string>;
  /** Items already rated Easy, so repeating the rating does not count twice. */
  knownItems: Set<string>;
  learning: number;
  known: number;
  /** Known words credited before any item: the baseline from the chosen level. */
  baselineKnown: number;
  /** Reviews per UTC day, `YYYY-MM-DD`. */
  reviewsByDay: Map<string, number>;
  nextItem: number;
};

const states = new Map<MockUserKey, MockLearning>();

function pathFor(level: CefrLevel): Enrollment["path"] {
  return level === "A1" || level === "A2" ? "beginner" : "reader";
}

/** Extra new words, so a fresh enrollment has a short session to run. */
const newWords: ReviewCard[] = [
  {
    itemId: null,
    lexemeId: "665f1c2ab3d4e5f6a7b8d010",
    lemma: "ser",
    pos: "AUX",
    gloss: "to be",
    isNew: true,
  },
  {
    itemId: null,
    lexemeId: "665f1c2ab3d4e5f6a7b8d011",
    lemma: "hacer",
    pos: "VERB",
    gloss: "to do, to make",
    isNew: true,
  },
];

function register(state: MockLearning, cards: readonly ReviewCard[]): void {
  for (const card of cards) {
    state.lexicon.add(card.lexemeId);
    if (card.itemId !== null) {
      state.itemLexemes.set(card.itemId, card.lexemeId);
      state.lexemeItems.set(card.lexemeId, card.itemId);
    }
  }
}

/** A returning learner: items already due, and the counts the progress fixture shows. */
function returning(): MockLearning {
  const state: MockLearning = {
    enrollments: [],
    queue: reviewQueue.cards.map((card) => ({ ...card })),
    answers: [],
    itemLexemes: new Map(),
    lexemeItems: new Map(),
    lexicon: new Set(),
    knownItems: new Set(),
    learning: 14,
    known: 96,
    baselineKnown: 1384,
    reviewsByDay: new Map(),
    nextItem: 1,
  };
  register(state, state.queue);
  return state;
}

/** A learner who has just enrolled: no items, zero counts, new words to start with. */
function fresh(enrollments: Enrollment[]): MockLearning {
  const state: MockLearning = {
    enrollments,
    queue: [reviewQueue.cards[2], ...newWords].map((card) => ({ ...card })),
    answers: [],
    itemLexemes: new Map(),
    lexemeItems: new Map(),
    lexicon: new Set(),
    knownItems: new Set(),
    learning: 0,
    known: 0,
    baselineKnown: 0,
    reviewsByDay: new Map(),
    nextItem: 1,
  };
  register(state, state.queue);
  return state;
}

/** `?learn=enrolled` in the browser starts the learner already enrolled in Spanish. */
function startsEnrolled(): boolean {
  const search = typeof location === "undefined" ? "" : location.search;
  return new URLSearchParams(search).get("learn") === "enrolled";
}

function stateFor(user: MockUserKey): MockLearning {
  const existing = states.get(user);
  if (existing) return existing;
  const created = returning();
  if (user === "learner" && startsEnrolled())
    created.enrollments.push(enrollmentFor("es-ES", "B1"));
  states.set(user, created);
  return created;
}

function enrollmentFor(language: string, level: CefrLevel): Enrollment {
  return {
    language,
    level,
    path: pathFor(level),
    placementCompletedAt: null,
  };
}

export function isMockLanguage(language: string): boolean {
  return mockLanguages.some((entry) => entry.code === language);
}

export function listMockEnrollments(user: MockUserKey): Enrollment[] {
  return [...stateFor(user).enrollments].sort((a, b) =>
    a.language.localeCompare(b.language),
  );
}

export function isEnrolled(user: MockUserKey, language: string): boolean {
  return stateFor(user).enrollments.some((e) => e.language === language);
}

/**
 * Enrolls a new learner, who starts with no items and zero counts. `undefined`
 * when already enrolled.
 */
export function enrollMock(
  user: MockUserKey,
  language: string,
  level: CefrLevel,
): Enrollment | undefined {
  const state = stateFor(user);
  if (state.enrollments.some((e) => e.language === language)) return undefined;
  const created = enrollmentFor(language, level);
  states.set(user, fresh([...state.enrollments, created]));
  return created;
}

/** Test setup: replaces the learner's enrollments. */
export function setMockEnrollments(
  user: MockUserKey,
  enrollments: Enrollment[],
): void {
  stateFor(user).enrollments = enrollments;
}

/** Test setup: replaces the queue, for example with an empty one or a long one. */
export function setMockQueue(user: MockUserKey, cards: ReviewCard[]): void {
  const state = stateFor(user);
  state.queue = cards;
  register(state, cards);
}

export function getMockQueue(user: MockUserKey, limit: number): ReviewCard[] {
  return stateFor(user).queue.slice(0, limit);
}

/**
 * Adds a word to the learner's reviews, as the items route does: one item per lexeme,
 * so adding again returns the same item. The new item is due now, so it joins the queue
 * and counts as learning in progress.
 */
export function adoptMockItem(
  user: MockUserKey,
  word: Pick<ReviewCard, "lexemeId" | "lemma" | "pos" | "gloss">,
): { itemId: string; created: boolean } {
  const state = stateFor(user);
  state.lexicon.add(word.lexemeId);
  const existing = state.lexemeItems.get(word.lexemeId);
  if (existing !== undefined) return { itemId: existing, created: false };
  const itemId = `665f1c2ab3d4e5f6a7b8e${String(900 + state.nextItem++).padStart(3, "0")}`;
  state.lexemeItems.set(word.lexemeId, itemId);
  state.itemLexemes.set(itemId, word.lexemeId);
  state.learning += 1;
  state.queue.push({ ...word, itemId, isNew: false });
  return { itemId, created: true };
}

/**
 * What the review state says about a word the learner has an item for: `known` once it
 * was rated Easy, else `learning`; `undefined` when there is no item. The library reads
 * this, so a word added in the reader and then reviewed shows the same status everywhere.
 */
export function mockItemStatus(
  user: MockUserKey,
  lexemeId: string,
): "learning" | "known" | undefined {
  const state = stateFor(user);
  const itemId = state.lexemeItems.get(lexemeId);
  if (itemId === undefined) return undefined;
  return state.knownItems.has(itemId) ? "known" : "learning";
}

export function mockAnswers(user: MockUserKey): readonly ReviewAnswer[] {
  return stateFor(user).answers;
}

const dayMs = 86_400_000;

export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const intervalDays: Readonly<Record<Rating, number>> = {
  again: 0,
  hard: 1,
  good: 3,
  easy: 7,
};

/**
 * Records an answer. Every answer is one review, even for a card that already left
 * the queue, as on the real server (the route is not idempotent). The due time is a
 * stand-in: the real server computes it with the FSRS engine. `undefined` when the
 * item or lexeme is unknown.
 */
export function answerMock(
  user: MockUserKey,
  answer: ReviewAnswer,
  now: Date,
): { itemId: string; due: string } | undefined {
  const state = stateFor(user);
  const lexemeId =
    answer.itemId !== undefined
      ? state.itemLexemes.get(answer.itemId)
      : answer.lexemeId;
  if (lexemeId === undefined || !state.lexicon.has(lexemeId)) return undefined;

  const index = state.queue.findIndex((card) => card.lexemeId === lexemeId);
  if (index >= 0) state.queue.splice(index, 1);

  let itemId = state.lexemeItems.get(lexemeId);
  if (itemId === undefined) {
    itemId = `665f1c2ab3d4e5f6a7b8e${String(900 + state.nextItem++).padStart(3, "0")}`;
    state.lexemeItems.set(lexemeId, itemId);
    state.itemLexemes.set(itemId, lexemeId);
    state.learning += 1;
  }
  state.answers.push(answer);
  if (answer.rating === "easy" && !state.knownItems.has(itemId)) {
    state.knownItems.add(itemId);
    state.known += 1;
    state.learning = Math.max(0, state.learning - 1);
  }
  const day = utcDay(now);
  state.reviewsByDay.set(day, (state.reviewsByDay.get(day) ?? 0) + 1);
  return {
    itemId,
    due: new Date(
      now.getTime() + intervalDays[answer.rating] * dayMs,
    ).toISOString(),
  };
}

export function progressMock(user: MockUserKey, now: Date): ProgressSummary {
  const state = stateFor(user);
  const reviewsLast7Days = Array.from({ length: 7 }, (_, offset) => {
    const day = utcDay(new Date(now.getTime() - (6 - offset) * dayMs));
    return { day, count: state.reviewsByDay.get(day) ?? 0 };
  });
  return {
    counts: { learning: state.learning, known: state.known },
    dueToday: state.queue.filter((card) => !card.isNew).length,
    estimatedKnownWords: state.baselineKnown + state.known,
    reviewsLast7Days,
  };
}

/** In-memory only: a page reload or a test reset starts over. */
export function resetMockLearning(): void {
  states.clear();
}
