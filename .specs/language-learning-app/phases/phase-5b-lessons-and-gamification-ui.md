# Phase 5b Lessons and gamification UI

Goal: Beginners follow a visual learning path and complete lessons, gamification appears for learners who enable it, and admins generate, review, and publish curricula.

Depends on: Phase 4b complete; Phase 5a contracts pull request merged into `phase/5` (`curriculum.ts`, `lessons.ts`, `gamification.ts`).

Track: B (experience). Ticket branches `phase/5b-<ticket-id>-<topic>` from `phase/5`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-5/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. Participate in consumer contract agreement before schema coding; implementation tickets depend on the reviewed contract merge and pin its commit. Use schema-validated fixtures with MSW; request amendments through separate Track A contract tickets. Coordinate root lockfile changes through linked Track A tooling tickets. API-consuming tickets require real-local-API verification before final review. Map all acceptance criteria to tickets or named human checkpoints; ticket progress never substitutes for track completion.

## In scope

1. Path `/learn/:lang/path`: a vertical sequence of units with locked, available, and completed states, CEFR level labels, and can-do statements in plain language.
2. Lesson player `/learn/:lang/lesson/:unitId`: dialogue view with speaker labels, short reader, then exercises using the Phase 4b renderers plus new `word_order` (tap tokens to build the sentence, tap again to remove; keyboard accessible) and `match` (tap pairs); completion screen with results.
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

- Files outside `apps/web/`.
- Any visual polish beyond these screens (Phase 6b).

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/5`, the Phase 5a flow works entirely through the UI: an admin publishes a `pt-PT` curriculum, a beginner with gamification on completes the first lesson and sees XP, streak, and Lorito, on desktop and Android.
- The mascot artwork is original and the report says so, with a note on how it was produced.
- The phase report is written to `.specs/language-learning-app/reports/phase-5b-lessons-and-gamification-ui.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.
