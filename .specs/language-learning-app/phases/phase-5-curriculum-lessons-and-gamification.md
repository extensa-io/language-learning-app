# Phase 5 Curriculum, lessons, and gamification

Goal: Admin-generated, published A1 and A2 curricula with prerequisite-based unlocking, shared validated lessons for beginners, and the gamification engine for XP, streaks, freezes, and levels. Beginners follow a visual learning path and complete lessons, gamification appears for learners who enable it, and admins generate, review, and publish curricula.

Depends on: Phase 4 released to `main` (validation pipeline, grading, verdict-to-rating application, gateway tasks).

Ticket branches: `phase/5-<ticket-id>-<topic>` from `phase/5` (lowercase ticket ID, for example `phase/5-p5-001-contracts`).

## Ticket execution

Three developers share one approved backlog under `tickets/phase-5/`, with IDs such as `P5-001`. Any confirmed developer may claim an eligible ticket; one session implements one claimed ticket after separate build-plan approval. Follow AGENTS.md for the authoritative ledger, atomic ticket/resource claims, allowed paths, shared-file coordination, agent pushes/PR creation, human review/merge, and coordinator-owned phase closeout. There are no architectural ownership tracks or blanket platform-before-experience merge rules.

Map every scope item and acceptance criterion below to a ticket or named human checkpoint. Reserve overlapping paths and named shared resources atomically, including `workspace-dependencies` for manifest/lockfile changes. Required dependencies merge first; independent tickets may proceed concurrently. API consumers use schema-validated MSW fixtures but require the real local API before final review. Ticket progress never substitutes for phase completion. Automatic concurrent claiming stays disabled until the approved coordination tooling and private shared ledger are operational.

## Required handoffs

The required contract ticket delivers the schemas below, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference. Obtain human non-author consumer agreement before schema coding and human review/merge before affected API/UI implementation.

API-consuming experience tickets depend on this phase's reviewed contract PR merged into `phase/5` (`curriculum.ts`, `lessons.ts`, `gamification.ts`). Pin the merged baseline in dependent tickets. Request contract amendments through a separate reviewed ticket rather than changing schemas silently in implementation.

## In scope

### Platform capabilities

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

### Experience capabilities

1. Path `/learn/:lang/path`: a vertical sequence of units with locked, available, and completed states, CEFR level labels, and can-do statements in plain language.
2. Lesson player `/learn/:lang/lesson/:unitId`: dialogue view with speaker labels, short reader, then exercises using the Phase 4 renderers plus new `word_order` (tap tokens to build the sentence, tap again to remove; keyboard accessible) and `match` (tap pairs); completion screen with results.
3. Today page: next lesson for beginner-path learners, due reviews, and gamification state when enabled.
4. Gamification UI when enabled: XP chip, streak counter with freeze indicators, level badge, celebration animations that respect reduced motion, and the Lorito mascot (an original simple geometric parrot SVG per design.md) with short encouraging lines in the design.md tone.
5. Settings: gamification switch per enrolled language.
6. Admin `/admin/curriculum`: per language, generate a draft, view units, grammar points, vocabulary counts, and validation issues, and publish.
7. Tests (MSW):
   - Path renders each unit state from fixtures.
   - Lesson player flows through dialogue, reader, and exercises; `word_order` and `match` submit correct shapes by pointer and by keyboard.
   - Gamification elements render only when enabled; the toggle sends the PATCH; reduced motion disables animations.
   - Admin curriculum: generate, view issues, publish disabled while blocking issues exist.

## Out of scope

- Curricula above A2, listening, speaking.
- Any visual polish beyond these screens (Phase 6).

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/5`, through the API: generate and publish a `pt-PT` curriculum, complete the first lesson as a beginner, see the next unit unlock, and see XP and streak update.
- The report records curriculum generation cost and time per language and the lesson validation rejection rate.
- On the Vercel preview of `phase/5`, the API preview flow above works entirely through the UI: an admin publishes a `pt-PT` curriculum, a beginner with gamification on completes the first lesson and sees XP, streak, and Lorito, on desktop and Android.
- The mascot artwork is original and the report says so, with a note on how it was produced.
- The phase report is written to `.specs/language-learning-app/reports/phase-5-curriculum-lessons-and-gamification.md` (contents defined in AGENTS.md).
- All required tickets have verified human non-author review and merge evidence, and a person verifies the complete phase preview end to end.
- `STATUS.md` marks the phase `complete` only after the required evidence is recorded.

## Open questions

- Native-speaker review of the variant rules seed for each language; record reviewers and changes.
- Whether 12 to 16 units is the right A1 and A2 size once real output is seen.
