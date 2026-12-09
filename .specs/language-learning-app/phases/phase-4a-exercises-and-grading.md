# Phase 4a Exercises and grading

Goal: AI-generated exercises for articles and for due reviews, validated before use, with deterministic and AI grading that explains mistakes and feeds the scheduler.

Depends on: Phase 3 released to `main` (articles with analyses, word statuses, learner items from articles, lemmatizer client, gateway).

Track: A (platform). Ticket branches `phase/4a-<ticket-id>-<topic>` from `phase/4`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-4/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. The first ticket delivers the contracts below, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference; obtain consumer agreement before schema coding and review/merge before API/UI implementation. Split remaining work into dependency-linked, non-overlapping owned tickets. Map every acceptance criterion to a ticket or named human checkpoint; ticket progress never substitutes for track completion.

## In scope

1. Contracts pull request first in `exercises.ts`:
   - `ExercisePayload` as a discriminated union: `cloze` (sentence with one `{{blank}}` marker, optional hint), `mcq` (question, four options), `short_answer` (question), `translation` (sentence, direction `to_en`).
   - `Exercise` (id, type, payload, targetLexemeIds) without answer keys; `ExerciseSet`.
   - `AttemptCreate` (answer string or option index, latencyMs); `Grade` (verdict `correct | minor_error | wrong`, errorType, explanation, correctedAnswer, ratingApplied).
   - `ContextQueue`: due review items as cloze exercises.
2. Gateway tasks with versioned prompts and Zod output schemas: `generateExercises` (article set and context cloze batch), `validateExercise`, `grade`.
3. Article exercise sets: `POST /api/learn/:lang/articles/:id/exercises` returns a cached set for the user and article or generates one: up to 4 cloze items on the article's learning and newly added lemmas, 2 multiple-choice comprehension questions, 1 short-answer question, 1 translation of a key sentence; `POST .../exercises/regenerate` replaces it.
4. In-context reviews: `GET /api/learn/:lang/reviews/queue?mode=context` returns cloze exercises for due lexeme items, generated in batches of up to 10 and cached per user and item until the item has been reviewed 3 times through them.
5. Validation pipeline per design.md Validation pipeline, using the lemmatizer for the cloze lemma check and the language's `variantRules`; invalid items regenerate once, then drop; validation status stored on each exercise.
6. Grading: `POST /api/learn/:lang/exercises/:id/attempts`:
   - `mcq`: deterministic.
   - `cloze`: normalized exact match is `correct`; a match that differs only in accents is `minor_error`; a different surface form of the target lemma (checked with the lemmatizer) is `minor_error`; anything else goes to the `grade` task, which may still return `wrong`. The `grade` task writes the explanation whenever the verdict is not `correct`.
   - `short_answer` and `translation`: the `grade` task.
   - The verdict maps to a rating through the engine table for each target item, updating FSRS and writing `reviews` events with `exerciseType`.
7. Typed errors (`needs_api_key`, `budget_exceeded`, `provider_error`) on every AI-backed route; flashcard reviews remain unaffected.
8. Tests:
   - Validation fixtures: two blanks, answer not matching the target lemma, duplicate options, two correct options, a Brazilian term in `pt-PT`, a Latin American term in `es-ES`; each is rejected, and a valid item passes.
   - Grading matrix against the real lemmatizer: exact, accent-only difference, wrong conjugation of the right lemma, wrong lemma.
   - The `grade` task is not called when deterministic grading decides (provider adapter spy).
   - Verdict-to-rating application and event writes; scheduling never reads a value from model output.
   - Cache reuse and regeneration rules for both article sets and context exercises.
   - Isolation with two users: exercises and attempts are owner-scoped; attempting another user's exercise returns `not_found`.
   - Answer keys never appear in any response.
   - Invalid model output handled as `provider_error`; Zod boundary tests for every new contract schema.

## Out of scope

- Lesson exercises and word-order or matching types (Phase 5a).
- XP and streaks (Phase 5a).
- Any screen (Phase 4b).

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/4`, through the API: generate an article set in Spanish and in Portuguese, answer each type, receive explanations for wrong answers, and see the targeted items rescheduled; context review works for due items.
- The report records the validation rejection rate per language and the token cost per article set.
- The phase report is written to `.specs/language-learning-app/reports/phase-4a-exercises-and-grading.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.

## Open questions

- Model choice per task (generation, validation, grading) per provider, balancing cost and quality; record measured rejection rates.
- Whether accent-only differences should be `minor_error` in every language or stricter for some; resolve with native-speaker testing.
