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
  learning: number;
  known: number;
  /** Reviews per UTC day, `YYYY-MM-DD`. */
  reviewsByDay: Map<string, number>;
  nextItem: number;
};

const states = new Map<MockUserKey, MockLearning>();

function pathFor(level: CefrLevel): Enrollment["path"] {
  return level === "A1" || level === "A2" ? "beginner" : "reader";
}

function fresh(): MockLearning {
  return {
    enrollments: [],
    queue: reviewQueue.cards.map((card) => ({ ...card })),
    answers: [],
    learning: 14,
    known: 96,
    reviewsByDay: new Map(),
    nextItem: 1,
  };
}

/** `?learn=enrolled` in the browser starts the learner already enrolled in Spanish. */
function startsEnrolled(): boolean {
  const search = typeof location === "undefined" ? "" : location.search;
  return new URLSearchParams(search).get("learn") === "enrolled";
}

function stateFor(user: MockUserKey): MockLearning {
  const existing = states.get(user);
  if (existing) return existing;
  const created = fresh();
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

/** `undefined` when already enrolled. */
export function enrollMock(
  user: MockUserKey,
  language: string,
  level: CefrLevel,
): Enrollment | undefined {
  const state = stateFor(user);
  if (state.enrollments.some((e) => e.language === language)) return undefined;
  const created = enrollmentFor(language, level);
  state.enrollments.push(created);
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
  stateFor(user).queue = cards;
}

export function getMockQueue(user: MockUserKey, limit: number): ReviewCard[] {
  return stateFor(user).queue.slice(0, limit);
}

export function mockAnswers(user: MockUserKey): readonly ReviewAnswer[] {
  return stateFor(user).answers;
}

const dayMs = 86_400_000;

export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Records an answer and removes the card from the queue. The due time is a
 * stand-in: the real server computes it with the FSRS engine.
 */
export function answerMock(
  user: MockUserKey,
  answer: ReviewAnswer,
  now: Date,
): { itemId: string; due: string } | undefined {
  const state = stateFor(user);
  const index = state.queue.findIndex((card) =>
    answer.itemId !== undefined
      ? card.itemId === answer.itemId
      : card.lexemeId === answer.lexemeId,
  );
  const card = state.queue[index];
  if (card === undefined) return undefined;
  state.queue.splice(index, 1);
  state.answers.push(answer);
  const itemId =
    card.itemId ??
    `665f1c2ab3d4e5f6a7b8e${String(900 + state.nextItem++).padStart(3, "0")}`;
  if (card.isNew) state.learning += 1;
  if (answer.rating === "easy") {
    state.known += 1;
    state.learning = Math.max(0, state.learning - (card.isNew ? 1 : 0));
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

const intervalDays: Readonly<Record<Rating, number>> = {
  again: 0,
  hard: 1,
  good: 3,
  easy: 7,
};

export function progressMock(user: MockUserKey, now: Date): ProgressSummary {
  const state = stateFor(user);
  const reviewsLast7Days = Array.from({ length: 7 }, (_, offset) => {
    const day = utcDay(new Date(now.getTime() - (6 - offset) * dayMs));
    return { day, count: state.reviewsByDay.get(day) ?? 0 };
  });
  return {
    counts: { learning: state.learning, known: state.known },
    dueToday: state.queue.filter((card) => !card.isNew).length,
    estimatedKnownWords: 1480 + state.known - 96,
    reviewsLast7Days,
  };
}

/** In-memory only: a page reload or a test reset starts over. */
export function resetMockLearning(): void {
  states.clear();
}
