# 17 Exercise player

Status: ready. Roadmap items: Exercise Player, Accent Helper, Feedback Panel.

Phase: 2, Reviews, reading, practice, and lessons (area C · Practice and path).

## Goal

A reusable player that presents one exercise at a time, collects an answer, shows graded feedback with an explanation, and ends with a summary. Article practice, in-context reviews, and later lessons all use it.

## Depends on

- 02 Design system (reading class, progress, dialogs), 04 API client and mocks.
- 15 Reader word interaction is not required; entry points arrive in spec 18.

## Background

Exercises are generated and validated by the backend, and answers are graded by the backend (often by a model, so grading can take a few seconds). The frontend renders exercise types, submits attempts, and shows the verdict, corrected answer, and explanation it receives. It decides nothing about correctness. Lesson exercises (word order and match) are added in spec 20 using the same renderer registry.

## In scope

### Player

1. **Component.** `ExercisePlayer` takes a list of exercises and an attempt handler, and reports completion. It is not tied to a route; spec 18 provides routes. A development-only route in the design system showcase renders it with mock exercises for visual checks.
2. **Flow.** One exercise at a time with a progress bar and "Exercise X of Y" (announced politely). The learner answers, presses **Check**, sees feedback, and presses **Continue**. After the last exercise, a summary.
3. **Renderer registry.** Renderers are registered by exercise type, so new types plug in without touching the player. Unknown or invalid exercises (failing the local schema) are skipped quietly; if none remain the player shows an error state with retry.
4. **Cloze.** The sentence in the reading font with an inline input at the blank, sized to the expected answer, with a hint (for example the lemma or a translation) shown when the backend provides one.
5. **Multiple choice.** Option buttons exposed as a radio group. Tapping or pressing `1` to `4` (up to the number of options) **selects**; **Check** or Enter submits, so a mis-tap is recoverable.
6. **Short answer.** A prompt and a single-line input. Enter submits.
7. **Translation.** The source sentence (reading font), a direction label supplied by the backend, and a text area. Enter inserts a new line; Ctrl or Cmd plus Enter, or the Check button, submits.
8. **Submitting.** Check is disabled until there is an answer and during submission. While waiting for grading, a "Checking your answer…" state keeps the learner's answer visible and inputs disabled. Double submission is impossible. On `provider_error` or `network_error` the answer is kept and a retry is offered; `rate_limited` shows a friendly wait message. A learner can always see and copy their own answer.

### Accent helper

9. **Characters by language.** A toolbar shown for cloze, short answer, and translation, with the characters of the exercise's language: French é è ê ë à â ç î ï ô û ù ü œ; Spanish á é í ó ú ü ñ ¿ ¡; Italian à è é ì ò ù; Portuguese á à â ã é ê í ó ô õ ú ç. The set is keyed by the base language of the code (the set is data, not branches in components).
10. **Behavior.** Pressing a character inserts it at the cursor or replaces the selection in the focused field, keeps focus and caret in the input, and works in both the inline cloze input and the text area. A **Shift** toggle switches the toolbar to uppercase.
11. **Accessibility.** The toolbar is a labelled group with one tab stop and arrow-key movement; each button has an accessible name ("Insert é"); buttons are at least 44 px on touch layouts. Not shown for multiple choice.

### Feedback panel

12. **Verdict.** Verdict text, an icon, and color (never color alone), using the backend's verdict values (correct, close, incorrect). An unrecognized verdict renders neutrally with the backend's wording.
13. **Details.** The learner's answer, the corrected or model answer when not fully correct, and the explanation in plain English. Explanation text is rendered as text only (no markup or links from the response).
14. **Continue.** Focus moves to Continue when feedback appears; Enter activates it. The verdict is announced politely.
15. **Reduced motion.** Transitions respect `prefers-reduced-motion`.

### Summary

16. **Counts.** Exercises completed and how many were correct, close, and incorrect. Warm tone, no scores or streaks. Actions (Done, New set, Back) are supplied by the caller.

### Data

17. **Schemas (local placeholders):** exercise (id, type, language, prompt data per type, optional hint), attempt request (exercise id, answer), attempt result (verdict, corrected answer, explanation).
18. **Mocks:** a mixed set of every type in each of the four languages, slow grading, and each failure through the simulated conditions from 04; grading in the mock is deterministic from magic answers.

### Tests

19. - Each renderer submits the right attempt shape; keyboard paths work (`1` to `4`, Enter, Ctrl or Cmd plus Enter).
    - Accent helper inserts at the caret, replaces a selection, keeps focus, and offers each language's characters; uppercase toggle works.
    - Feedback shows each verdict, corrected answer, explanation, and focus on Continue; unknown verdicts render neutrally.
    - Checking state keeps the answer; errors keep the answer and offer retry; no double submission.
    - Invalid exercises are skipped; all-invalid shows the error state.
    - Progress and summary counts are correct.

## Out of scope

- Routes, entry points, and AI-unavailable gating (18).
- `word_order` and `match` exercises (20).
- Audio, handwriting, timers, hearts, and scoring.
- Editing or reporting bad exercises.

## Decisions and assumptions

- Multiple choice requires an explicit Check so a stray tap does not submit.
- Exercises that fail the local schema are skipped silently; the backend already validates content, so this is only a safety net.
- Explanations are plain text. **Assumption:** the backend sends plain text, not markdown.

## Acceptance criteria

- With mocks, every exercise type can be completed by keyboard alone and by touch, with accent buttons working in both input kinds, at 320 px and in both themes.
- Typecheck, lint, and tests pass.
