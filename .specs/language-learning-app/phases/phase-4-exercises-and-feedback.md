# Phase 4 Exercises and feedback

Goal: AI-generated exercises for articles and for due reviews, validated before use, with deterministic and AI grading that explains mistakes and feeds the scheduler. Learners practice an article or their due reviews through exercises, get immediate feedback with explanations, and can switch reviews between flashcards and in-context mode.

Depends on: Phase 3 released to `main` (articles with analyses, word statuses, learner items from articles, lemmatizer client, gateway).

Ticket branches: `phase/4-<ticket-id>-<topic>` from `phase/4` (lowercase ticket ID, for example `phase/4-p4-001-contracts`).

## Ticket execution

Three developers share one approved backlog under `tickets/phase-4/`, with IDs such as `P4-001`. Any confirmed developer may claim an eligible ticket; one session implements one claimed ticket after separate build-plan approval. Follow AGENTS.md for the authoritative ledger, atomic ticket/resource claims, allowed paths, shared-file coordination, agent pushes/PR creation, human review/merge, and coordinator-owned phase closeout. There are no architectural ownership tracks or blanket platform-before-experience merge rules.

Map every scope item and acceptance criterion below to a ticket or named human checkpoint. Reserve overlapping paths and named shared resources atomically, including `workspace-dependencies` for manifest/lockfile changes. Required dependencies merge first; independent tickets may proceed concurrently. API consumers use schema-validated MSW fixtures but require the real local API before final review. Ticket progress never substitutes for phase completion. Automatic concurrent claiming stays disabled until the approved coordination tooling and private shared ledger are operational.

## Required handoffs

The required contract ticket delivers the schemas below, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference. Obtain human non-author consumer agreement before schema coding and human review/merge before affected API/UI implementation.

API-consuming experience tickets depend on this phase's reviewed contract PR merged into `phase/4` (`exercises.ts`). Pin the merged baseline in dependent tickets. Request contract amendments through a separate reviewed ticket rather than changing schemas silently in implementation.

## In scope

### Platform capabilities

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

### Experience capabilities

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

- Lesson exercises and word-order or matching types (Phase 5).
- XP and streaks (Phase 5).
- Lessons and gamification (Phase 5).

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/4`, through the API: generate an article set in Spanish and in Portuguese, answer each type, receive explanations for wrong answers, and see the targeted items rescheduled; context review works for due items.
- The report records the validation rejection rate per language and the token cost per article set.
- On the Vercel preview of `phase/4`, a learner practices an article and runs an in-context review session through the UI on desktop and Android.
- The phase report is written to `.specs/language-learning-app/reports/phase-4-exercises-and-feedback.md` (contents defined in AGENTS.md).
- All required tickets have verified human non-author review and merge evidence, and a person verifies the complete phase preview end to end.
- `STATUS.md` marks the phase `complete` only after the required evidence is recorded.

## Open questions

- Model choice per task (generation, validation, grading) per provider, balancing cost and quality; record measured rejection rates.
- Whether accent-only differences should be `minor_error` in every language or stricter for some; resolve with native-speaker testing.
