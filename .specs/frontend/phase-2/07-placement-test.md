# 07 Placement test

Status: ready. Roadmap item: Placement Test.

Phase: 2, Reviews, reading, practice, and lessons (area A · Review and Today).

## Goal

A newly enrolled learner finds their starting level by marking words they know. The test is adaptive and driven entirely by the backend; the frontend renders batches, collects answers, shows progress, and presents the result.

## Depends on

- 02 Design system, 03 Responsive layout, 04 API client and mocks.
- 06 Onboarding and Today (enrollment, and the placeholder `/learn/:lang/placement` route this spec replaces).

## Background

Placement uses the CEFR scale (A1 to C2). The frontend contains no placement logic: it does not choose words, decide batch sizes, estimate level, or decide when the test ends. The backend returns the next batch or the final result. A learner who chose "Start from scratch" in 06 never sees this flow.

## In scope

### Flow (`/learn/:lang/placement`)

1. **Route guard.** Requires an enrollment for `:lang`; otherwise not-found. If placement is already complete for that enrollment, redirect to the result screen rather than restarting.
2. **Intro screen.** Explains in plain, warm language what the test is, roughly how long it takes (no promised question count), that there are no wrong answers and no penalty for "Not sure", and what the CEFR levels mean in one line each (A1 beginner up to C2 near-native). A "Start" button begins; a secondary "Skip for now" returns to Today, leaving the enrollment without a placement. That language's card on Today then shows a "Take the placement test" prompt in place of the review button until placement is completed or started from scratch.
3. **Batch screen.** Shows the words of the current batch exactly as the backend sends them. For each word the learner marks **I know it** or **Not sure**. Words appear one at a time: a large word with its part of speech, the two buttons, and automatic advance after each answer. A small **Back** control lets the learner change the previous answer within the current batch only (not across batches, since earlier batches are already submitted). After the last word in the batch is answered the answers are submitted; the response is either the next batch or the final result.
4. **Keyboard on desktop.** `Y` marks "I know it" and `N` marks "Not sure", and the focused word advances. Shortcuts are active only when no text field has focus, are shown as hints on desktop widths only, and never replace the buttons. Buttons are fully operable by keyboard and touch (touch targets at least 44 px).
5. **Progress indicator.** A stepper showing the current CEFR band (A1 through C2), highlighting the band the test is currently probing. It makes no promise of a total number of questions or time remaining. Accessible name and `aria-current` on the active band; changes are announced politely to screen readers.
6. **Submitting state.** Buttons are disabled while a batch is being submitted; double submission is prevented. A failed submit shows a retry message and keeps the learner's answers.
7. **Resume.** If the backend reports an in-progress placement, the learner is dropped back into the current batch with a short "Welcome back, let's pick up where you left off" note. If the backend does not return resume data, the flow starts from the intro again with no error. The mock supports resume through its in-memory state.
8. **Leaving mid-test.** Navigating away does not discard anything the backend already has. A confirmation is not required; the learner can leave freely. Browser refresh restores the current batch through resume.
9. **Result screen.** Shows the CEFR level in a clear heading, a plain-language description of what that level means, and the starting path in one or two sentences, all from the backend response. A single primary **Go to Today** button. No scores, percentages, or comparisons. Warm tone; no pass/fail framing.
10. **Today integration.** After a result, the enrollment card on Today reflects a completed placement. A skipped or unfinished placement shows the "Take the placement test" prompt (or "Continue placement" when one is in progress). This updates the Today spec's enrolled-state card; the card must handle a placement status.

### Data

11. **Schemas (local placeholders, per 04):** placement state (status: not started, in progress, complete; current batch with word ids, lemma, and part of speech; probed CEFR band), batch answer submission, placement result (CEFR level, description, starting path summary).
12. **Hooks:** `usePlacement(lang)`, `useStartPlacement`, `useSubmitBatch` with typed errors, keyed per language and invalidating enrollments on completion.
13. **Mock handlers and fixtures:** a scripted adaptive sequence (for example three to five batches across bands ending in a result), stateful so resume works; fixtures for a not-started, in-progress, and complete placement. Simulated conditions from 04 apply (slow, errors, `rate_limited`).

### Tests

14. - Intro renders and starts the test; "Skip for now" returns to Today.
    - Batch renders the words the mock returns; answering all words submits one request with the right answer shape.
    - `Y` and `N` shortcuts work, are inert while an input has focus, and are hidden on narrow widths.
    - Stepper highlights the current band and updates as the mock advances.
    - Submitting state blocks double submission; a failed submit keeps answers and offers retry; `rate_limited` shows its message.
    - Resume: an in-progress mock state returns the learner to the current batch; no resume data falls back to the intro.
    - Result screen renders level, description, and starting path; Go to Today navigates and Today shows the completed state.
    - Visiting placement for an already-complete enrollment redirects to the result; for a non-enrolled language shows not-found.

## Out of scope

- Retaking placement later (not requested; can become its own ticket).
- Choosing or changing level manually.
- Any placement logic, scoring, or word selection in the frontend.
- Lessons, library recommendations based on level (later specs).

## Conventions

- Design system components and semantic tokens only; warm, encouraging copy per the design doc, never judgmental about "Not sure".
- Level is never conveyed by color alone (text label always present).
- Respect `prefers-reduced-motion` for any step transitions.

## Acceptance criteria

- A mock learner can enroll, complete placement through several adaptive batches by mouse, touch-sized buttons, and `Y`/`N`, and land on Today with the result reflected.
- Reloading mid-test returns to the current batch in mock mode.
- The flow is usable at 320 px width with no horizontal scrolling.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: one word at a time; Back within a batch only; Skip for now leaves the enrollment unplaced with a prompt on Today.
