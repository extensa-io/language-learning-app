# Phase 2 Reviews, reading, practice, and lessons

Goal: The whole learning loop. A shared core (language registry, lemmatizer, lexicon with cached glosses, FSRS engine and word status rules, enrollments and learner items), then three feature areas built at the same time: **A · Review and Today** (onboarding, placement, flashcard and in-context reviews, progress, Today, gamification), **B · Read** (feeds, links and pasted text, library, the signature reader, similar articles), and **C · Practice and path** (exercise generation, validation and grading, the exercise player, curriculum, learning path, and lessons). Learners enroll, take placement, review, read real articles, practice with AI-graded exercises, and beginners follow a generated path.

Depends on: Phase 1 released to `main` (sessions, admin, gateway, `ping` task).

Ticket branches: `phase/2-<ticket-id>-<topic>` from `phase/2` (lowercase ticket ID, for example `phase/2-p2-001-core-contracts`).

This spec merges the former Phases 2 (Placement and reviews), 3 (Content library and reader), 4 (Exercises and feedback), and 5 (Curriculum, lessons, and gamification) without dropping scope; the former Phase 6 is now Phase 3. Approved by `extensa-io` on 2026-12-14 to fit the hackathon calendar.

## Hackathon cut (revision 2)

Scope note (revision 2, approved by `extensa-io` on 2026-12-15 in team Slack, relayed by `mikikob-mongodb`): the hackathon presentation is one to two business days away, so this phase delivers one demo story end to end in Spanish (`es-ES`). Everything under "Deferred" keeps its text in the sections below and moves to a follow-up phase; it is deferred, not dropped. Where this section and the rest of the spec conflict, this section wins.

**Demo story.** A learner logs in, enrolls in Spanish choosing their level, pastes an article, and reads it with every word marked known, learning, or unknown. They open a word to see its gloss, add it to their reviews, do a short flashcard session, and see their progress counts change.

**In scope.**

- Shared core, `es-ES` only: language registry (`seed:languages` inserts `es-ES` enabled; other languages may be seeded disabled), lemmatizer with `es_core_news_sm` only, lexicon build and import for Spanish, `gloss` task and cache, engine (FSRS wrapper, `lemmaStatus`, `verdictToRating`), enrollments, learner items and `reviews` events, indexes for `languages`, `lexemes`, `enrollments`, `learnerItems`, `reviews`, `articles`.
- Area A: `GET /api/learn/:lang/reviews/queue` (flashcards only), `POST /api/learn/:lang/reviews`, `GET /api/learn/:lang/progress`; enrollment, review session, and progress screens; Learn navigation.
- Area B: `POST /api/learn/:lang/articles` with `{ kind: text }` only, `GET /api/learn/:lang/articles?sort=recent`, `GET` and `DELETE /api/learn/:lang/articles/:id`, `GET /api/learn/:lang/words/:lexemeId`, `POST /api/learn/:lang/items`; add-text dialog, library list (Recent), and the reader per design.md Signature feature UI without "Practice this article" and similar articles.
- Ingestion of pasted text only: normalization, hashing, per-owner dedupe, lemmatizer analysis and the `articleAnalyses` cache. No URL fetch, Readability, or embedding.

**Changes caused by the cut.**

- No placement: `EnrollmentCreate` is `{ language, level }` with `level` one of `A1`, `A2`, `B1`, `B2`, `C1`, chosen by the learner as the level they start at. `baselineRank` is the upper bound of the band below the chosen level per design.md Placement bands (A1 0, A2 1,000, B1 2,000, B2 4,000, C1 8,000); `path` follows the level as placement would set it; `placementCompletedAt` stays `null`.
- Paste a link is not offered, because it requires the SSRF guard (invariant 11). It returns together with the guard.
- The lexicon build lives in the lemmatizer package (`lemmatizer.lexicon`, run by `pnpm lexicon:build`) instead of `scripts/lexicon/build.py`, so it inherits the existing Python checks. `pnpm lexicon:import` stays in TypeScript.

**Deferred to a follow-up phase.**

- Area A: placement, gamification and Lorito, Today, the review mode switch and in-context reviews, gamification settings.
- Area B: paste a link, SSRF guard, feeds and the feeds cron (`CRON_SECRET`), recommended sort and ranking, similar articles, the `autoEmbed` vector index, "Practice this article".
- Area C: all items.
- Languages `fr-FR`, `it-IT`, `pt-PT` (pipelines, lexicons, variant rules).
- Stretch, only after the in-scope items merge: one AI-graded cloze on the reader's learning words, through a separately approved ticket.

**Acceptance for this revision** (replaces the acceptance criteria below until a follow-up phase reinstates them):

- `pnpm check` passes.
- The in-scope tests exist and pass: lemmatizer pytest for Spanish (irregular form "tuvimos" to "tener", offsets, 401, 413, 422), lexicon import idempotency and malformed-file rejection, engine unit tests, gloss cache holds no `userId` and schema-failing gloss output is not cached, Zod boundary tests for every new contract schema, `knownRatio` and token status unit tests, review queue order and the daily new limit, and two-user isolation tests for enrollments, learner items, reviews, progress, articles, and words.
- The demo story is verified through the UI on desktop against the real local API. A Vercel preview run of the lemmatizer is a follow-up, not a gate; its bundle size is recorded if measured.
- The report records ingestion time for a 1,500-word pasted article and the Spanish lexicon size, and lists every deferred item as a deviation.
- The phase report and `STATUS.md` follow AGENTS.md.

## Ticket execution

Three developers share one approved backlog under `tickets/phase-2/`, with IDs such as `P2-001`. Any confirmed developer may claim an eligible ticket; one session implements one claimed ticket after separate build-plan approval. Follow AGENTS.md for the authoritative ledger, atomic ticket/resource claims, allowed paths, shared-file coordination, agent pushes/PR creation, human review/merge, and coordinator-owned phase closeout.

Areas group scope for planning and parallel work; they are not ownership. Staffing follows the Phase 1 split for the rest of the project: `nraboy` takes the web tickets of every area (their own ID range in the graph, by team agreement), and the other two developers take the core and area backend tickets. Web tickets build on MSW once their area's contract merges and get their final review against the real local API. Everyone builds the core first; an area starts once the core tickets it needs and its own contract merge.

Map every scope item and acceptance criterion below to a ticket or named human checkpoint. Reserve overlapping paths and named shared resources atomically, including `workspace-dependencies` for manifest/lockfile changes. Required dependencies merge first; independent tickets may proceed concurrently. API consumers use schema-validated MSW fixtures but require the real local API before final review. Ticket progress never substitutes for phase completion.

## Required handoffs

One contract ticket for the core and one per area. Each delivers its schemas, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference. Obtain human non-author consumer agreement (it may be given in the contract PR review) and human review/merge before affected API/UI implementation. Pin the merged baseline in dependent tickets. Request contract amendments through a separate reviewed ticket rather than changing schemas silently in implementation.

- Core contract: `languages.ts`, `enrollments.ts`, and the internal lemmatizer HTTP boundary.
- Area A contract: `placement.ts`, `reviews.ts`, `progress.ts`, `gamification.ts`, and the Today response.
- Area B contract: `feeds.ts`, `articles.ts`, `words.ts`.
- Area C contract: `exercises.ts` (including `ContextQueue`), `curriculum.ts`, `lessons.ts`.

## Cross-area dependencies

The areas are mostly independent; these items cross them and are scheduled last in their area:

- C's article exercise sets (C.3) need B's articles and analyses. C builds context exercises and the validation and grading pipeline first.
- B's "Practice this article" (B experience 7) needs C's article exercise sets and exercise player.
- A's review mode switch (A experience 6) needs C's context queue (C.4).
- A's gamification engine applies on exercise attempts and lesson completions (C routes), and A's gamification UI appears on C's exercise summary and lesson completion screens.
- A's Today "next lesson" (A.7 and A experience 3) needs C's path (C.6).

## In scope

### Shared core

#### Platform

1. Core contract pull request first:
   - `languages.ts`: `LanguageSummary` (code, name, nativeName).
   - `enrollments.ts`: `EnrollmentCreate` (language), `Enrollment` (language, level, path, placementCompletedAt).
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
5. Glosses: gateway task `gloss` (batches of up to 50 lemmas, English gloss of at most 8 words each, Zod schema), cached in `lexemes.glosses.en`. Callers fill missing glosses in one batch; if the gateway returns `needs_api_key` or `provider_error`, the gloss is `null` and the feature still works.
6. Engine in `packages/engine` (pure, no I/O):
   - ts-fsrs wrapper: `newCard(now)`, `applyRating(card, rating, now)`, `retrievability(card, now)`.
   - `lemmaStatus(item | undefined, rank, baselineRank, now)` per design.md Learning engine rules.
   - `verdictToRating` table per design.md.
7. Enrollments: `POST /api/enrollments`, `GET /api/enrollments`; one per user and language; `dailyNewLimit` 10.
8. Learner items: repository for `learnerItems` (create from a lexeme with a `source`, apply a rating through the engine) and the `reviews` time-series event writer, shared by A (reviews), B (adding words), and C (grading, lessons).
9. Indexes per design.md for `languages`, `lexemes`, `enrollments`, `learnerItems`, `reviews`.
10. Tests:
    - Lemmatizer (pytest): irregular forms per language (fr "étions" to "être", es "tuvimos" to "tener", it "andavamo" to "andare", pt "fizemos" to "fazer"), offsets match the input text, 401 without token, 413 over the limit, 422 for an unknown language.
    - Lexicon import is idempotent and rejects malformed files.
    - Engine unit tests: rating transitions, retrievability monotonic decay, status rules including the baseline, verdict table.
    - Gloss cache holds no `userId`; gloss output failing the schema is not cached.
    - Isolation with two users for enrollments and learner items.
    - Zod boundary tests for every new contract schema.

### Area A · Review and Today

#### Platform

1. Area A contract:
   - `placement.ts`: `PlacementBatch` (band, items of lemma, pos, lexemeId), `PlacementAnswers` (band, known lexeme ids, unknown lexeme ids), `PlacementStep` (next batch or final result with level, path, baselineRank).
   - `reviews.ts`: `ReviewCard` (itemId, lexemeId, lemma, pos, gloss or null, isNew), `ReviewQueue`, `ReviewAnswer` (itemId, rating, latencyMs), `ReviewResult` (next due).
   - `progress.ts`: `ProgressSummary` (counts by status, dueToday, estimatedKnownWords, reviewsLast7Days per day).
   - `gamification.ts`: `GamificationState` (enabled, xp, level, todayXp, streak current, longest, freezes), `GamificationToggle` (enabled).
   - Today response: due count, next available unit for beginner-path learners, gamification state.
2. Placement logic in `packages/engine`: band sampling, stop rule, level and baseline computation.
3. Placement: `POST /api/learn/:lang/placement/start`, `POST /api/learn/:lang/placement/answer` returning the next batch or the result; on completion, set `level`, `path`, `baselineRank`, `placementCompletedAt`, and create learner items for known words above the baseline (rated `good`).
4. Reviews:
   - `GET /api/learn/:lang/reviews/queue?limit=20`: due items by `fsrs.due`, then new lexemes up to the remaining daily new limit; fills missing glosses for its cards in one batch.
   - `POST /api/learn/:lang/reviews`: applies the rating, updates the item, writes a `reviews` event. New lexemes become items on their first answer.
5. `GET /api/learn/:lang/progress` using aggregation over `learnerItems` and the `reviews` time-series.
6. Gamification engine in `packages/engine/src/gamification.ts` per design.md Gamification rules, applied on every review answer, exercise attempt, and lesson completion (the last two cross into C); `GET /api/learn/:lang/gamification`; `PATCH /api/enrollments/:lang/gamification`.
7. Today data: `GET /api/learn/:lang/today` returning due count, next available unit for beginner-path learners (needs C's path), and gamification state.
8. Tests:
   - Engine: placement stop rule and level for scripted answer patterns.
   - Review flow against the real database: queue order, new-item limit per UTC day, answer updates state and writes one event.
   - Isolation with two users: queue, answers, placement, progress, today data, and gamification never touch the other's items; answering another user's item id returns `not_found`.
   - Gamification pure tests: XP table, streak across UTC midnight, freeze earning and automatic consumption, the two-freeze cap, the level curve. XP accrues while display is disabled.
   - Zod boundary tests for every new contract schema.

#### Experience

1. Onboarding: when a learner has no enrollment, Home shows the four language cards; choosing one enrolls and starts placement.
2. Placement flow `/learn/:lang/placement`: an intro explaining the test and the CEFR levels in plain language; batches of words with "I know it" and "Not sure" buttons (keyboard Y and N on desktop); a per-band progress indicator; a result screen with the level, what it means, and the starting path.
3. Home becomes "Today": a card per enrolled language with due count, a Start review button, and an "Add a language" entry; next lesson for beginner-path learners (needs C's path) and gamification state when enabled.
4. Review session `/learn/:lang/review`: flashcard with the lemma and part of speech; reveal shows the gloss (or a note that it is unavailable with a link to AI settings); rating buttons Again, Hard, Good, Easy (keyboard 1 to 4); progress through the queue; a session summary with counts.
5. Progress `/learn/:lang/progress`: counts by status, estimated known words, due today, and a 7-day bar chart of reviews.
6. Review session mode switch, Flashcards or In context, remembered per language (needs C's context queue).
7. Navigation gains Learn, with a language switcher when several are enrolled.
8. Gamification UI when enabled: XP chip, streak counter with freeze indicators, level badge, celebration animations that respect reduced motion, and the Lorito mascot (an original simple geometric parrot SVG per design.md) with short encouraging lines in the design.md tone; shown on Today, review summary, and C's exercise summary and lesson completion.
9. Settings: gamification switch per enrolled language.
10. Tests (MSW):
    - Onboarding enrolls and routes to placement.
    - Placement advances through batches, supports keyboard answers, and renders the result.
    - Review session: reveal, each rating sends the right answer, keyboard shortcuts, the null-gloss state, the summary.
    - Progress renders counts and the chart from fixture data; empty state for a new enrollment.
    - Mode switch fetches the context queue and persists the choice.
    - Gamification elements render only when enabled; the toggle sends the PATCH; reduced motion disables animations.

### Area B · Read

#### Platform

1. Area B contract:
   - `feeds.ts`: `FeedCreate` (url), `Feed` (id, url, title, lastFetchedAt, lastError).
   - `articles.ts`: `ArticleCreate` as a discriminated union (`{ kind: link, url }` or `{ kind: text, title?, text }`), `ArticleListItem` (id, title, source, knownRatio, newLemmaCount, wordCount, createdAt), `ArticleDetail` (id, title, url, text, tokens with status `known | learning | unknown | ignored` and lemma id, knownRatio), `SimilarArticles`.
   - `words.ts`: `WordLookup` (lexemeId, lemma, pos, gloss or null, status), `LearnItemCreate` (lexemeId).
2. SSRF guard `apps/server/src/lib/safe-fetch.ts` per design.md Content pipeline.
3. Ingestion service `ingestArticle(userId, language, input)` per design.md Content pipeline: extraction with Readability and linkedom, normalization, hashing, per-owner dedupe, analysis cache in `articleAnalyses`, article storage with text, and asynchronous Atlas-managed embedding through the `autoEmbed` index (model `voyage-4`). No direct embedding API call or application vector field. Reading succeeds independently of search indexing readiness. Lemmas not in the lexicon are stored in the analysis and treated as `unknown` with a null lexeme id.
4. Env schema addition: `CRON_SECRET`. Hosted automated embedding requires no Voyage API key.
5. Feeds: `GET`, `POST`, `DELETE /api/learn/:lang/feeds` (POST fetches and parses the feed to validate it), `POST /api/learn/:lang/feeds/:id/refresh`, and `GET /api/cron/feeds` (requires `CRON_SECRET`) processing feeds per design.md; `vercel.json` cron entry, hourly.
6. Articles: `POST /api/learn/:lang/articles`, `GET /api/learn/:lang/articles?sort=recommended|recent`, `GET /api/learn/:lang/articles/:id`, `DELETE /api/learn/:lang/articles/:id`. Ranking and `knownRatio` per design.md, computed per request from the analysis and the learner's items.
7. Words: `GET /api/learn/:lang/words/:lexemeId` (gloss through the cache and the gateway), `POST /api/learn/:lang/items` (creates a learner item from a lexeme with `source: article`).
8. Similar: `GET /api/learn/:lang/articles/:id/similar` using the text of the owner-verified source article as the `$vectorSearch` query, pre-filtered on `userId` and `language`, limit 5, excluding the article itself. Contract examples cover empty results while indexing catches up/no matches and typed search-unavailable errors; no query vectors or indexing wait in ingestion.
9. Indexes: `feeds`, `articles`, and the Atlas Vector Search index on `articles.text` (`autoEmbed`, text modality, model `voyage-4`, filter fields `userId` and `language`), applied by migrate.
10. Tests:
    - SSRF guard: rejects loopback, private, link-local, and reserved addresses, non-http schemes, redirects into private ranges, bodies over 2 MB, and slow responses; allows a public fixture server.
    - Readability extraction from HTML fixtures; RSS and Atom parsing from fixtures; malformed feed rejected.
    - Dedupe per owner; the same text from two users shares one analysis but creates two isolated articles.
    - `knownRatio` and token status unit tests, including the baseline, ignored tokens, and lemmas missing from the lexicon.
    - Ranking order for a fixture set around the target band.
    - Isolation with two users across list, detail, delete, feeds, word-adding, and similar search (run with the real autoEmbed index on a verified compatible atlas-local image or an isolated Atlas test database; no mocked search substitute).
    - Cron route rejects requests without the secret; batch limits respected.
    - Ingestion/read succeeds before search readiness; eventual real search returns only owned same-language articles. Search failure produces the reviewed typed unavailable result.
    - Zod boundary tests for every new contract schema, lemmatizer responses and search results.

#### Experience

1. Library `/learn/:lang/library`: tabs Recommended and Recent; cards with title, source icon (feed, link, text), a known-percentage pill, new-word count, and word count; empty state that invites adding content.
2. Add content dialog: Paste a link or Paste text (title optional), with validation from the contracts schema, a processing state, and typed error messages (fetch blocked, too short, too long).
3. Feeds `/learn/:lang/feeds`: add by URL, list with last fetch and last error, refresh now, remove with confirmation.
4. Reader `/learn/:lang/read/:id`, implemented exactly as design.md Signature feature UI: Literata text from token offsets, status styles by shape and color, accessible labels, sticky header with the known-words meter, popover with lemma, part of speech, gloss (or unavailable state), and "Add to my reviews" that updates every occurrence of the lemma immediately; arrow-key navigation between unknown words; similar articles at the end; delete article.
5. Navigation gains Library.
6. Tests (MSW):
   - Library renders both sorts, the empty state, and the pills from fixtures.
   - Add-content validation and each typed error.
   - Feeds add, error display, refresh, and remove.
   - Reader: each status renders a distinct class and label; the popover opens by click and by keyboard; adding a word updates all occurrences and sends one request; the unavailable-gloss state; similar list renders.
7. "Practice this article" at the end of the reader, opening the exercise player for the article's set, with a "New set" action (needs C's article exercise sets and player).

### Area C · Practice and path

#### Platform

1. Area C contract:
   - `exercises.ts`: `ExercisePayload` as a discriminated union: `cloze` (sentence with one `{{blank}}` marker, optional hint), `mcq` (question, four options), `short_answer` (question), `translation` (sentence, direction `to_en`); `Exercise` (id, type, payload, targetLexemeIds) without answer keys; `ExerciseSet`; `AttemptCreate` (answer string or option index, latencyMs); `Grade` (verdict `correct | minor_error | wrong`, errorType, explanation, correctedAnswer, ratingApplied); `ContextQueue`: due review items as cloze exercises.
   - `curriculum.ts`: `PathView` (units with order, CEFR level, title, canDo, status `locked | available | completed`), `AdminCurriculumDraft` (units, grammar points, vocabulary counts, validation issues), `CurriculumGenerate` (language).
   - `lessons.ts`: `Lesson` (unitId, dialogue lines with speaker and text, reader text, exercises without answer keys), lesson exercise types extending the union with `word_order` (shuffled tokens) and `match` (pairs), `LessonCompletion` (answers per exercise), `LessonResult`.
2. Gateway tasks with versioned prompts and Zod output schemas: `generateExercises` (article set and context cloze batch), `validateExercise`, `grade`, `generateCurriculum`, `generateLesson`.
3. Article exercise sets (needs B's articles): `POST /api/learn/:lang/articles/:id/exercises` returns a cached set for the user and article or generates one: up to 4 cloze items on the article's learning and newly added lemmas, 2 multiple-choice comprehension questions, 1 short-answer question, 1 translation of a key sentence; `POST .../exercises/regenerate` replaces it.
4. In-context reviews: `GET /api/learn/:lang/reviews/queue?mode=context` returns cloze exercises for due lexeme items, generated in batches of up to 10 and cached per user and item until the item has been reviewed 3 times through them.
5. Validation pipeline per design.md Validation pipeline, using the lemmatizer for the cloze lemma check and the language's `variantRules`; invalid items regenerate once, then drop; validation status stored on each exercise.
6. Grading: `POST /api/learn/:lang/exercises/:id/attempts`:
   - `mcq`: deterministic.
   - `cloze`: normalized exact match is `correct`; a match that differs only in accents is `minor_error`; a different surface form of the target lemma (checked with the lemmatizer) is `minor_error`; anything else goes to the `grade` task, which may still return `wrong`. The `grade` task writes the explanation whenever the verdict is not `correct`.
   - `short_answer` and `translation`: the `grade` task.
   - The verdict maps to a rating through the engine table for each target item, updating FSRS and writing `reviews` events with `exerciseType`.
7. Typed errors (`needs_api_key`, `provider_error`) on every AI-backed route; flashcard reviews remain unaffected.
8. Curriculum generation (admin only):
   - `POST /api/admin/curricula/:lang/generate`: the `generateCurriculum` task produces 12 to 16 A1 and A2 units with can-do statements, grammar points with prerequisites, and unit vocabulary; stored as a new `draft` version.
   - Deterministic validation: every vocabulary lemma exists in `lexemes`; the prerequisite graph is acyclic; every unit has at least one can-do statement and 15 to 40 vocabulary lemmas; issues are stored on the draft.
   - `GET /api/admin/curricula/:lang`, `POST /api/admin/curricula/:lang/publish` (archives the previous published version; rejects drafts with blocking issues).
9. Path: `GET /api/learn/:lang/path` computing unit status with `$graphLookup` over `grammarPoints.prerequisites` against the learner's `lessonProgress`.
10. Lessons:
    - `GET /api/learn/:lang/lessons/:unitId` returns the cached lesson for the published version or generates it with `generateLesson`, constrained to the vocabulary of the unit and all earlier units, then validated per design.md (95 percent vocabulary rule, variant check, exercise checks including the new types). Generation uses the requesting user's key source.
    - `POST /api/learn/:lang/lessons/:unitId/complete`: grades deterministically where possible and through `grade` otherwise, writes `lessonProgress`, creates learner items for the unit's vocabulary and grammar points with `source: lesson`, and writes review events.
11. Indexes for `exercises`, `curricula`, `grammarPoints`, `lessons`, `lessonProgress`.
12. Tests:
    - Validation fixtures: two blanks, answer not matching the target lemma, duplicate options, two correct options, a Brazilian term in `pt-PT`, a Latin American term in `es-ES`; each is rejected, and a valid item passes.
    - Grading matrix against the real lemmatizer: exact, accent-only difference, wrong conjugation of the right lemma, wrong lemma.
    - The `grade` task is not called when deterministic grading decides (provider adapter spy).
    - Verdict-to-rating application and event writes; scheduling never reads a value from model output.
    - Cache reuse and regeneration rules for both article sets and context exercises.
    - Isolation with two users: exercises and attempts are owner-scoped; attempting another user's exercise returns `not_found`; `lessonProgress` and path status are owner-scoped.
    - Answer keys never appear in any response.
    - Invalid model output handled as `provider_error`.
    - `$graphLookup` unlocking on fixture graphs, including a diamond dependency and a deep chain.
    - Curriculum validation rejects unknown lemmas and cycles; publish rejects blocked drafts; learners get 403 on every admin curriculum route.
    - Lesson vocabulary constraint enforced; `pt-PT` and `es-ES` variant violations rejected; `word_order` and `match` deterministic checks.
    - `curricula`, `grammarPoints`, and `lessons` documents never contain `userId` (invariant 8).
    - Zod boundary tests for every new contract schema.

#### Experience

1. Exercise player: one exercise at a time with a progress bar; renderers for `cloze` (inline input in Literata), `mcq` (option buttons, keyboard 1 to 4), `short_answer`, and `translation` (textarea); submit with Enter.
2. Accent helper: a row of character buttons per language (French é è ê ë à â ç î ï ô û ù ü œ; Spanish á é í ó ú ü ñ ¿ ¡; Italian à è é ì ò ù; Portuguese á à â ã é ê í ó ô õ ú ç) that inserts at the cursor.
3. Feedback panel after each answer: verdict with color and icon, corrected answer, explanation, and Continue; a session summary.
4. AI-unavailable states: needs a key (link to settings) and provider failure (plain explanation); flashcards stay available.
5. Path `/learn/:lang/path`: a vertical sequence of units with locked, available, and completed states, CEFR level labels, and can-do statements in plain language.
6. Lesson player `/learn/:lang/lesson/:unitId`: dialogue view with speaker labels, short reader, then exercises using the exercise player renderers plus new `word_order` (tap tokens to build the sentence, tap again to remove; keyboard accessible) and `match` (tap pairs); completion screen with results.
7. Admin `/admin/curriculum`: per language, generate a draft, view units, grammar points, vocabulary counts, and validation issues, and publish.
8. Tests (MSW):
   - Each renderer submits the right attempt shape; keyboard paths work.
   - Accent helper inserts at the cursor position.
   - Feedback renders each verdict, including explanation and corrected answer.
   - Typed AI errors render their states.
   - Path renders each unit state from fixtures.
   - Lesson player flows through dialogue, reader, and exercises; `word_order` and `match` submit correct shapes by pointer and by keyboard.
   - Admin curriculum: generate, view issues, publish disabled while blocking issues exist.

## Out of scope

- Curricula above A2, listening, speaking.
- Any visual polish beyond these screens (Phase 3).

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- The lemmatizer function deploys on the Vercel preview of `phase/2` with all four pipelines, and its bundle size is recorded in the report and is under the Python function limit.
- Per-area preview checkpoints on the Vercel preview of `phase/2`, each verified through the UI on desktop and Android as the area finishes:
  - Core and A: a learner enrolls in Spanish, completes placement, finishes a flashcard review session, and sees progress change.
  - B: subscribe to a Spanish feed, paste a link, paste text; the list is ranked; an article's detail shows token statuses; adding a word changes its status on the next read; similar articles return only the caller's articles; the cron run ingests new feed items; the reader remains readable at 320 px width.
  - C: generate an article set in Spanish and in Portuguese, answer each type, receive explanations for wrong answers, and see the targeted items rescheduled; context review works for due items; an admin generates and publishes a `pt-PT` curriculum, a beginner completes the first lesson and sees the next unit unlock.
  - A with C: a beginner with gamification on completes a lesson and sees XP, streak, and Lorito; Today shows the next lesson; the review mode switch runs an in-context session.
- The report records: ingestion time for a 1,500-word article; the validation rejection rate per language; curriculum generation time per language and the lesson validation rejection rate.
- The mascot artwork is original and the report says so, with a note on how it was produced.
- The phase report is written to `.specs/language-learning-app/reports/phase-2-reviews-reading-practice-and-lessons.md` (contents defined in AGENTS.md).
- All required tickets have verified non-author review and merge evidence, and a person verifies the complete phase preview end to end (the final check confirms what the area checkpoints already showed).
- `STATUS.md` marks the phase `complete` only after the required evidence is recorded.

## Open questions

- Python function bundle size with four pipelines; if over the limit, split the function per language pair and record the change.
- Whether the CEFR band thresholds by rank produce sensible placement results for a native-level tester in Spanish; tune and record.
- wordfreq data license terms and the exact attribution wording.
- Verify current `voyage-4` autoEmbed availability, M10 index/storage limits (storage auto-scaling enabled) and billing; record actual observed costs only where measurable.
- Verify local autoEmbed support; if unavailable, configure an isolated Atlas integration test database. Record ingestion and search-readiness latency separately.
- Behavior for sites that block server-side fetching or paywall content; the user can paste the text instead.
- Model choice per task (generation, validation, grading) per provider, balancing speed and quality; record measured rejection rates.
- Whether accent-only differences should be `minor_error` in every language or stricter for some; resolve with native-speaker testing.
- Native-speaker review of the variant rules seed for each language; record reviewers and changes.
- Whether 12 to 16 units is the right A1 and A2 size once real output is seen.
- Stretch items if time runs short, decided at Phase 2 planning (candidates: gamification and Lorito in A, similar articles in B, `word_order` and `match` in C).
