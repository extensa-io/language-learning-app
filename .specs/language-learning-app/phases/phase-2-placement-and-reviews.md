# Phase 2 Placement and reviews

Goal: The language registry, a working lemmatizer, a ranked lexicon with cached glosses, the FSRS engine, placement, the review queue, and progress for each enrolled language. Learners can enroll in a language, take the placement test, run flashcard review sessions, and see their progress.

Depends on: Phase 1 released to `main` (sessions, admin, gateway with usage metering, `ping` task).

Ticket branches: `phase/2-<ticket-id>-<topic>` from `phase/2` (lowercase ticket ID, for example `phase/2-p2-001-contracts`).

## Ticket execution

Three developers share one approved backlog under `tickets/phase-2/`, with IDs such as `P2-001`. Any confirmed developer may claim an eligible ticket; one session implements one claimed ticket after separate build-plan approval. Follow AGENTS.md for the authoritative ledger, atomic ticket/resource claims, allowed paths, shared-file coordination, agent pushes/PR creation, human review/merge, and coordinator-owned phase closeout. There are no architectural ownership tracks or blanket platform-before-experience merge rules.

Map every scope item and acceptance criterion below to a ticket or named human checkpoint. Reserve overlapping paths and named shared resources atomically, including `workspace-dependencies` for manifest/lockfile changes. Required dependencies merge first; independent tickets may proceed concurrently. API consumers use schema-validated MSW fixtures but require the real local API before final review. Ticket progress never substitutes for phase completion. Automatic concurrent claiming stays disabled until the approved coordination tooling and private shared ledger are operational.

## Required handoffs

The required contract ticket delivers the schemas below, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference. Obtain human non-author consumer agreement before schema coding and human review/merge before affected API/UI implementation. Include the internal lemmatizer HTTP boundary in the reviewed handoff.

API-consuming experience tickets depend on this phase's reviewed contract PR merged into `phase/2` (`languages.ts`, `enrollments.ts`, `placement.ts`, `reviews.ts`, `progress.ts`). Pin the merged baseline in dependent tickets. Request contract amendments through a separate reviewed ticket rather than changing schemas silently in implementation.

## In scope

### Platform capabilities

1. Contracts pull request first:
   - `languages.ts`: `LanguageSummary` (code, name, nativeName).
   - `enrollments.ts`: `EnrollmentCreate` (language), `Enrollment` (language, level, path, placementCompletedAt).
   - `placement.ts`: `PlacementBatch` (band, items of lemma, pos, lexemeId), `PlacementAnswers` (band, known lexeme ids, unknown lexeme ids), `PlacementStep` (next batch or final result with level, path, baselineRank).
   - `reviews.ts`: `ReviewCard` (itemId, lexemeId, lemma, pos, gloss or null, isNew), `ReviewQueue`, `ReviewAnswer` (itemId, rating, latencyMs), `ReviewResult` (next due).
   - `progress.ts`: `ProgressSummary` (counts by status, dueToday, estimatedKnownWords, reviewsLast7Days per day).
2. Language registry: `languages` schema and `pnpm seed:languages` inserting `fr-FR`, `es-ES`, `it-IT`, `pt-PT` with spaCy model names and the variant rules seed from design.md; `GET /api/languages` lists enabled languages.
3. Lemmatizer, replacing nothing (health stays):
   - `POST /api/lemmatize` with body `{ language, text }` (text up to 50,000 characters, 413 above), returning `tokens[] { text, lemma, pos, start, end, isAlpha, isPunct }` and `sentences[] { start, end }`.
   - Pipelines `fr_core_news_sm`, `es_core_news_sm`, `it_core_news_sm`, `pt_core_news_sm`, loaded lazily per language and cached per process; only the tagger, lemmatizer, and sentence components enabled.
   - Unsupported language returns 422; token auth as in Phase 0.
   - TypeScript client in `apps/server/src/lib/lemmatizer.ts` parsing responses with Zod.
4. Lexicon:
   - `scripts/lexicon/build.py` (`pnpm lexicon:build`): for each language, take the top 30,000 word forms from wordfreq, lemmatize each with spaCy, aggregate frequency by `(lemma, pos)`, drop `PROPN`, `NUM`, `PUNCT`, `SYM`, `X`, keep the top 20,000, assign `rank` and `cefrBand` by the thresholds in design.md, and write `data/lexicon/<language>.json`.
   - `pnpm lexicon:import`: validates the files with Zod and upserts `lexemes` idempotently.
   - Attribution for wordfreq data in the README and a `data/lexicon/README.md`.
5. Glosses: gateway task `gloss` (batches of up to 50 lemmas, English gloss of at most 8 words each, Zod schema), cached in `lexemes.glosses.en`. The review queue fills missing glosses for its cards in one batch; if the gateway returns `needs_api_key` or `budget_exceeded`, cards carry `gloss: null` and the session still works.
6. Engine in `packages/engine` (pure, no I/O):
   - ts-fsrs wrapper: `newCard(now)`, `applyRating(card, rating, now)`, `retrievability(card, now)`.
   - `lemmaStatus(item | undefined, rank, baselineRank, now)` per design.md Learning engine rules.
   - `verdictToRating` table per design.md.
   - Placement logic: band sampling, stop rule, level and baseline computation.
7. Enrollments: `POST /api/enrollments`, `GET /api/enrollments`; one per user and language; `dailyNewLimit` 10.
8. Placement: `POST /api/learn/:lang/placement/start`, `POST /api/learn/:lang/placement/answer` returning the next batch or the result; on completion, set `level`, `path`, `baselineRank`, `placementCompletedAt`, and create learner items for known words above the baseline (rated `good`).
9. Reviews:
   - `GET /api/learn/:lang/reviews/queue?limit=20`: due items by `fsrs.due`, then new lexemes up to the remaining daily new limit.
   - `POST /api/learn/:lang/reviews`: applies the rating, updates the item, writes a `reviews` event. New lexemes become items on their first answer.
10. `GET /api/learn/:lang/progress` using aggregation over `learnerItems` and the `reviews` time-series.
11. Indexes per design.md for `languages`, `lexemes`, `enrollments`, `learnerItems`, `reviews`.
12. Tests:
    - Lemmatizer (pytest): irregular forms per language (fr "étions" to "être", es "tuvimos" to "tener", it "andavamo" to "andare", pt "fizemos" to "fazer"), offsets match the input text, 401 without token, 413 over the limit, 422 for an unknown language.
    - Lexicon import is idempotent and rejects malformed files.
    - Engine unit tests: rating transitions, retrievability monotonic decay, status rules including the baseline, placement stop rule and level for scripted answer patterns, verdict table.
    - Review flow against the real database: queue order, new-item limit per day in the user's timezone, answer updates state and writes one event.
    - Isolation with two users: queue, answers, placement, and progress never touch the other's items; answering another user's item id returns `not_found`.
    - Gloss cache holds no `userId`; gloss output failing the schema is not cached.
    - Zod boundary tests for every new contract schema.

### Experience capabilities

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

- Articles, feeds, or exercises (Phases 3 and 4).
- Gamification, curriculum, lessons (Phase 5).
- Library, reader, exercises, lessons, gamification.

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- The lemmatizer function deploys on the Vercel preview of `phase/2` with all four pipelines, and its bundle size is recorded in the report and is under the Python function limit.
- On the preview, through the API: enroll in Spanish, complete placement, run a review session, and see progress change.
- On the Vercel preview of `phase/2`, a learner enrolls in Spanish, completes placement, finishes a review session, and sees progress, on desktop and Android.
- The phase report is written to `.specs/language-learning-app/reports/phase-2-placement-and-reviews.md` (contents defined in AGENTS.md).
- All required tickets have verified human non-author review and merge evidence, and a person verifies the complete phase preview end to end.
- `STATUS.md` marks the phase `complete` only after the required evidence is recorded.

## Open questions

- Python function bundle size with four pipelines; if over the limit, split the function per language pair and record the change.
- Whether the CEFR band thresholds by rank produce sensible placement results for a native-level tester in Spanish; tune and record.
- wordfreq data license terms and the exact attribution wording.
