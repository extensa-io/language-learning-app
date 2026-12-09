# Phase 5a Curriculum and gamification

Goal: Admin-generated, published A1 and A2 curricula with prerequisite-based unlocking, shared validated lessons for beginners, and the gamification engine for XP, streaks, freezes, and levels.

Depends on: Phase 4 released to `main` (validation pipeline, grading, verdict-to-rating application, gateway tasks).

Track: A (platform). Ticket branches `phase/5a-<ticket-id>-<topic>` from `phase/5`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-5/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. The first ticket delivers the contracts below, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference; obtain consumer agreement before schema coding and review/merge before API/UI implementation. Split remaining work into dependency-linked, non-overlapping owned tickets. Map every acceptance criterion to a ticket or named human checkpoint; ticket progress never substitutes for track completion.

## In scope

1. Contracts pull request first:
   - `curriculum.ts`: `PathView` (units with order, CEFR level, title, canDo, status `locked | available | completed`), `AdminCurriculumDraft` (units, grammar points, vocabulary counts, validation issues), `CurriculumGenerate` (language).
   - `lessons.ts`: `Lesson` (unitId, dialogue lines with speaker and text, reader text, exercises without answer keys), lesson exercise types extending the union with `word_order` (shuffled tokens) and `match` (pairs), `LessonCompletion` (answers per exercise), `LessonResult`.
   - `gamification.ts`: `GamificationState` (enabled, xp, level, todayXp, streak current, longest, freezes), `GamificationToggle` (enabled).
2. Curriculum generation (admin only):
   - `POST /api/admin/curricula/:lang/generate`: the `generateCurriculum` task produces 12 to 16 A1 and A2 units with can-do statements, grammar points with prerequisites, and unit vocabulary; stored as a new `draft` version.
   - Deterministic validation: every vocabulary lemma exists in `lexemes`; the prerequisite graph is acyclic; every unit has at least one can-do statement and 15 to 40 vocabulary lemmas; issues are stored on the draft.
   - `GET /api/admin/curricula/:lang`, `POST /api/admin/curricula/:lang/publish` (archives the previous published version; rejects drafts with blocking issues).
3. Path: `GET /api/learn/:lang/path` computing unit status with `$graphLookup` over `grammarPoints.prerequisites` against the learner's `lessonProgress`.
4. Lessons:
   - `GET /api/learn/:lang/lessons/:unitId` returns the cached lesson for the published version or generates it with `generateLesson`, constrained to the vocabulary of the unit and all earlier units, then validated per design.md (95 percent vocabulary rule, variant check, exercise checks including the new types). Generation is billed to the requesting user's key source.
   - `POST /api/learn/:lang/lessons/:unitId/complete`: grades deterministically where possible and through `grade` otherwise, writes `lessonProgress`, creates learner items for the unit's vocabulary and grammar points with `source: lesson`, and writes review events.
5. Gamification engine in `packages/engine/src/gamification.ts` per design.md Gamification rules, applied on every review answer, exercise attempt, and lesson completion; `GET /api/learn/:lang/gamification`; `PATCH /api/enrollments/:lang/gamification`.
6. Today data: `GET /api/learn/:lang/today` returning due count, next available unit for beginner-path learners, and gamification state.
7. Indexes for `curricula`, `grammarPoints`, `lessons`, `lessonProgress`.
8. Tests:
   - `$graphLookup` unlocking on fixture graphs, including a diamond dependency and a deep chain.
   - Curriculum validation rejects unknown lemmas and cycles; publish rejects blocked drafts; learners get 403 on every admin curriculum route.
   - Lesson vocabulary constraint enforced; `pt-PT` and `es-ES` variant violations rejected; `word_order` and `match` deterministic checks.
   - Gamification pure tests: XP table, streak across local midnight in two timezones, a DST transition, freeze earning and automatic consumption, the two-freeze cap, the level curve.
   - XP accrues while display is disabled.
   - `curricula`, `grammarPoints`, and `lessons` documents never contain `userId` (invariant 8).
   - Isolation with two users for `lessonProgress`, path status, today data, and gamification.
   - Zod boundary tests for every new contract schema.

## Out of scope

- Any screen (Phase 5b).
- Curricula above A2, listening, speaking.

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/5`, through the API: generate and publish a `pt-PT` curriculum, complete the first lesson as a beginner, see the next unit unlock, and see XP and streak update.
- The report records curriculum generation cost and time per language and the lesson validation rejection rate.
- The phase report is written to `.specs/language-learning-app/reports/phase-5a-curriculum-and-gamification.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.

## Open questions

- Native-speaker review of the variant rules seed for each language; record reviewers and changes.
- Whether 12 to 16 units is the right A1 and A2 size once real output is seen.
