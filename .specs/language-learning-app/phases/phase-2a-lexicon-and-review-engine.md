# Phase 2a Lexicon and review engine

Goal: The language registry, a working lemmatizer, a ranked lexicon with cached glosses, the FSRS engine, placement, the review queue, and progress for each enrolled language.

Depends on: Phase 1 released to `main` (sessions, admin, gateway with usage metering, `ping` task).

Track: A (platform). Ticket branches `phase/2a-<ticket-id>-<topic>` from `phase/2`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-2/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. The first ticket delivers the contracts below, including the internal lemmatizer HTTP boundary, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference; obtain consumer agreement before schema coding and review/merge before API/UI implementation. Split remaining work into dependency-linked, non-overlapping owned tickets. Map every acceptance criterion to a ticket or named human checkpoint; ticket progress never substitutes for track completion.

## In scope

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
   - Unsupported language returns 422; token auth as in Phase 0a.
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

## Out of scope

- Articles, feeds, or exercises (Phases 3a and 4a).
- Gamification, curriculum, lessons (Phase 5a).
- Any screen (Phase 2b).

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- The lemmatizer function deploys on the Vercel preview of `phase/2` with all four pipelines, and its bundle size is recorded in the report and is under the Python function limit.
- On the preview, through the API: enroll in Spanish, complete placement, run a review session, and see progress change.
- The phase report is written to `.specs/language-learning-app/reports/phase-2a-lexicon-and-review-engine.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.

## Open questions

- Python function bundle size with four pipelines; if over the limit, split the function per language pair and record the change.
- Whether the CEFR band thresholds by rank produce sensible placement results for a native-level tester in Spanish; tune and record.
- wordfreq data license terms and the exact attribution wording.
