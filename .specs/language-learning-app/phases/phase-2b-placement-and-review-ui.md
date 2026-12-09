# Phase 2b Placement and review UI

Goal: Learners can enroll in a language, take the placement test, run flashcard review sessions, and see their progress.

Depends on: Phase 1b complete; Phase 2a contracts pull request merged into `phase/2` (`languages.ts`, `enrollments.ts`, `placement.ts`, `reviews.ts`, `progress.ts`).

Track: B (experience). Ticket branches `phase/2b-<ticket-id>-<topic>` from `phase/2`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-2/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. Participate in consumer contract agreement before schema coding; implementation tickets depend on the reviewed contract merge and pin its commit. Use schema-validated fixtures with MSW; request amendments through separate Track A contract tickets. Coordinate root lockfile changes through linked Track A tooling tickets. API-consuming tickets require real-local-API verification before final review. Map all acceptance criteria to tickets or named human checkpoints; ticket progress never substitutes for track completion.

## In scope

1. Onboarding: when a learner has no enrollment, Home shows the four language cards; choosing one enrolls and starts placement.
2. Placement flow `/learn/:lang/placement`: an intro explaining the test and the CEFR levels in plain language; batches of words with "I know it" and "Not sure" buttons (keyboard Y and N on desktop); a per-band progress indicator; a result screen with the level, what it means, and the starting path.
3. Home becomes "Today": a card per enrolled language with due count, a Start review button, and an "Add a language" entry.
4. Review session `/learn/:lang/review`: flashcard with the lemma and part of speech; reveal shows the gloss (or a note that it is unavailable with a link to AI settings); rating buttons Again, Hard, Good, Easy (keyboard 1 to 4); progress through the queue; a session summary with counts.
5. Progress `/learn/:lang/progress`: counts by status, estimated known words, due today, and a 7-day bar chart of reviews.
6. Navigation gains Learn, with a language switcher when several are enrolled.
7. Tests (MSW):
   - Onboarding enrolls and routes to placement.
   - Placement advances through batches, supports keyboard answers, and renders the result.
   - Review session: reveal, each rating sends the right answer, keyboard shortcuts, the null-gloss state, the summary.
   - Progress renders counts and the chart from fixture data; empty state for a new enrollment.

## Out of scope

- Library, reader, exercises, lessons, gamification.
- Files outside `apps/web/`.

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/2`, a learner enrolls in Spanish, completes placement, finishes a review session, and sees progress, on desktop and Android.
- The phase report is written to `.specs/language-learning-app/reports/phase-2b-placement-and-review-ui.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.
