# 20 Lesson player

Status: ready. Roadmap items: Lesson Player, Word Order and Match Exercises.

Phase: 2, Reviews, reading, practice, and lessons (area C · Practice and path).

## Goal

A learner works through one unit's lesson: a short dialogue, a short reading, then exercises, and finishes with a results screen. It adds two tap-based exercise types to the exercise player.

## Depends on

- 17 Exercise player (renderer registry, feedback, accent helper), 14 and 15 (reader rendering and word popover, reused), 19 Learning path (route entry).

## In scope

### Lesson (`/learn/:lang/lesson/:unitId`)

1. **Route.** Requires an enrollment and an available or completed unit; locked or unknown units show a friendly "not available yet" page linking back to the path. Lessons are generated the first time they are requested, so a **Preparing your lesson…** state polls until ready, with a failure state offering retry and a way back to the path.
2. **Stages and stepper.** Three stages shown as a labelled stepper: **Dialogue, Read, Practice**. The learner moves forward with **Continue**; Back is available within the dialogue and reading stages. Leaving mid-lesson is allowed (an Exit control returns to the path) and restarts the lesson from the beginning next time (assumption below).
3. **Dialogue.** A conversation with speaker labels, lines in the reading font, alternating alignment or clear speaker markers that do not depend on color alone, and a **Show English** toggle that reveals translations per line or for all lines. The toggle persists for the session.
4. **Short reading.** A short text rendered with the reader's styling (14) and, when tokens are provided, the word popover (15) so learners can look up words. No known-words meter. Adding words to reviews from here is allowed through the same behavior as the reader.
5. **Practice.** The exercise player (17) runs the lesson's exercises with all existing renderers plus the two below. Feedback, retry, and the summary behave as specified in 17.
6. **Completion screen.** A warm results screen: exercises correct, close, and incorrect, a one-line encouragement, a **Continue to next lesson** button when the next unit is available, **Back to the path**, and **Review what you learned** linking to Today's review when items are due. XP and celebrations appear only when gamification is enabled (spec 21).
7. **Completion is recorded** by the backend when the learner finishes; the frontend sends it once and refreshes the path and Today.
8. **Errors.** Submit and network failures keep the learner's work and offer retry (as in 17); AI states (needs key, provider error) apply only to the exercises that require AI, using spec 18's shared component, while the dialogue and reading remain usable.
9. **Reduced motion and accessibility.** Stage transitions respect `prefers-reduced-motion`; the stepper announces the current stage; focus moves to the stage heading on each change.

### Word order exercise

10. **Presentation.** A prompt (for example the English sentence to build) and a bank of shuffled word tokens. Tapping a token moves it to the answer line; tapping a token in the answer line returns it to the bank. Tokens are buttons with at least 44 px touch targets and wrap at 320 px.
11. **Keyboard.** Tab moves through the bank, Enter or Space moves the focused token to the answer line, and from the answer line Enter or Space or Backspace returns it. A polite live region announces "Added: word" and "Removed: word" and the current sentence.
12. **Submitting.** Check is disabled until the answer line has at least one token; the attempt is the ordered list of tokens. Feedback shows the correct sentence from the backend.
13. **No drag and drop.** Reordering is done by removing and re-adding (decision below).

### Match exercise

14. **Presentation.** Two columns (stacked on narrow screens) of items to pair, for example words and meanings. Selecting an item in one column and then an item in the other pairs them; paired items show a matching number or label and a check icon, never color alone, and selecting a paired item unpairs it.
15. **Keyboard.** Items are buttons in a grouped list; Enter or Space selects; the same flow works with the keyboard; announcements describe pairs formed and removed.
16. **Submitting.** Check is enabled when all items are paired; the attempt is the list of pairs; feedback shows which pairs were correct and the correct pairing.

### Data

17. **Schemas (local placeholders):** lesson (status, dialogue lines with speaker and English, reading text and optional tokens, exercises), the extended exercise union for `word_order` and `match`, completion request and result.
18. **Hooks:** `useLesson(unitId)` (polls while preparing), `useCompleteLesson`.
19. **Mocks:** a full lesson with all exercise types in `pt-PT`, a preparing lesson, a failed preparation, a locked unit, an exercise needing AI with each unavailable error.

### Tests

20. - Preparing state polls then renders; locked and unknown units show the not-available page.
    - Dialogue shows speakers and the English toggle; reading renders and the word popover works; stepper and Back and Continue behave.
    - Word order builds and edits a sentence by pointer and keyboard, announces changes, and submits the ordered tokens; Check disabled when empty.
    - Match pairs, unpairs, and submits all pairs by pointer and keyboard; Check disabled until complete.
    - Completion sends once, refreshes the path and Today, shows counts and the next lesson action.
    - Errors preserve work; AI unavailable states appear only for AI exercises.

## Out of scope

- Audio, speaking, or listening exercises.
- Drag and drop, timers, hearts, or lives.
- Resuming a lesson mid-way.
- Editing or flagging lesson content.

## Decisions and assumptions

- Leaving a lesson restarts it next time. Exercise attempts are saved by the backend as they happen, so nothing is lost. **Confirm with the backend** if resume is wanted.
- No drag and drop, because tap and keyboard interaction is simpler and accessible.
- Pairing and ordering are checked by the backend only after Check, never instantly in the browser.

## Acceptance criteria

- With mocks, a beginner completes a full lesson by touch and by keyboard only, including both new exercise types, and returns to a path showing the unit as completed, at 320 px in both themes.
- Typecheck, lint, and tests pass.
