# Phase 4b Exercise experience

Goal: Learners practice an article or their due reviews through exercises, get immediate feedback with explanations, and can switch reviews between flashcards and in-context mode.

Depends on: Phase 3b complete; Phase 4a contracts pull request merged into `phase/4` (`exercises.ts`).

Track: B (experience). Branches `phase/4b-<topic>` from `phase/4`.

## In scope

1. "Practice this article" at the end of the reader, opening the exercise player for the article's set, with a "New set" action.
2. Exercise player: one exercise at a time with a progress bar; renderers for `cloze` (inline input in Literata), `mcq` (option buttons, keyboard 1 to 4), `short_answer`, and `translation` (textarea); submit with Enter.
3. Accent helper: a row of character buttons per language (French é è ê ë à â ç î ï ô û ù ü œ; Spanish á é í ó ú ü ñ ¿ ¡; Italian à è é ì ò ù; Portuguese á à â ã é ê í ó ô õ ú ç) that inserts at the cursor.
4. Feedback panel after each answer: verdict with color and icon, corrected answer, explanation, and Continue; a session summary.
5. Review session gains a mode switch, Flashcards or In context, remembered per language.
6. AI-unavailable states: needs a key (link to settings) and budget reached (plain explanation); flashcards stay available.
7. Tests (MSW):
   - Each renderer submits the right attempt shape; keyboard paths work.
   - Accent helper inserts at the cursor position.
   - Feedback renders each verdict, including explanation and corrected answer.
   - Mode switch fetches the context queue and persists the choice.
   - Typed AI errors render their states.

## Out of scope

- Lessons and gamification (Phase 5b).
- Files outside `apps/web/`.

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/4`, a learner practices an article and runs an in-context review session through the UI on desktop and Android.
- The phase report is written to `.specs/language-learning-app/reports/phase-4b-exercise-experience.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.
