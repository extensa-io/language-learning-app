# Phase 2 report — Reviews, reading, practice, and lessons

- Phase spec: `.specs/language-learning-app/phases/phase-2-reviews-reading-practice-and-lessons.md` (revision 2, hackathon cut)
- Ticket graph: `.specs/language-learning-app/phases/phase-2-reviews-reading-practice-and-lessons-tickets.md` (revision 1)
- Integration branch: `phase/2` at `66531ce` (PR #59 merge), 2026-12-16; created from `main` at `a57571a` (PR #49 merge, the Phase 2 ticket graph)
- Coordinator: `extensa-io` (closeout ticket P2-007)
- Status: **H3 pending.** Every ticket is merged, the gate passes and the agent-run real-API pass succeeded; the phase is complete only after `extensa-io` verifies the demo story through the UI on desktop (H3).

## What was built

One demo story end to end in Spanish (`es-ES`): a learner enrolls at a chosen level, pastes an article, reads it with every word marked known, learning or unknown, opens a word for its gloss, adds it to their reviews, does a flashcard session and sees their progress change.

| Ticket | Scope | PR | Merge |
|---|---|---|---|
| P2-001 | Contracts: `languages.ts`, `enrollments.ts` (with `level`), `reviews.ts`, `progress.ts`, `articles.ts` (text only), `words.ts`, the lemmatize request/response; valid/invalid tests, schema-validated fixtures, endpoint behavior reference; `ts-fsrs` and the Phase 2 script lines | #50 | `b3423e8` |
| P2-002 | Document schemas, repositories and indexes for `languages`, `lexemes`, `enrollments`, `learnerItems`, `reviews` (time series), `articles`, `articleAnalyses`; `seed:languages`, `lexicon:import`; the `gloss` gateway task and shared gloss cache; the lemmatizer HTTP client; the `learn` plugin with the enrollment check and `GET /api/languages` | #52 | `218660e` |
| P2-003 | Pure engine: ts-fsrs wrapper (`newCard`, `applyRating`, `retrievability`), `lemmaStatus`, `tokenStatus`, `knownRatio`, `verdictToRating`, `baselineRankForLevel`, `pathForLevel` | #54 | `cc3c1b9` |
| P2-004 | `POST`/`GET /api/enrollments`, review queue (due items, then new words up to the daily limit per UTC day, glosses in one batch), answers scheduled by the engine with one review event each, progress (status counts, due today, estimated known words, reviews per UTC day) | #59 | `66531ce` |
| P2-005 | `POST /api/lemmatize` for Spanish (`es_core_news_sm`), bearer token, size and language checks, UTF-16 offsets; `pnpm lexicon:build` (wordfreq + spaCy) | #57 | `9b06d86` |
| P2-006 | Pasted-text ingestion (NFC, whitespace, sha256, per-owner dedupe, shared `articleAnalyses`), articles `POST`/`GET`/`GET :id`/`DELETE`, word lookup, `POST /api/learn/:lang/items`; the `@parlot/engine` link for `apps/server` | #58 | `47bd1f1` |
| P2-201 | Web: enrollment with level, review session, progress screen, Learn navigation | #51 | `a173a77` |
| P2-202 | Web: library (Recent), add-text dialog, reader with token statuses, known-words meter, word popover with "Add to my reviews", delete | #55 | `1bcfc65` |

Process PRs into `phase/2`: #53 (no local CodeRabbit CLI review before pushing), #56 (human review limited to sensitive paths; one confirmed GitHub identity per developer). The ticket graph merged to `main` in #49.

## Acceptance criteria (revision 2)

| Criterion | Evidence | State |
|---|---|---|
| `pnpm check` passes | Local on `66531ce`, Node 26.15.0, atlas-local up: exit 0 (tsc build, ESLint, Prettier, Vitest 81 files / 1160 tests, Ruff, Ruff format, mypy strict, pytest 57). CI `pnpm check` success on every merged head | met |
| Lemmatizer pytest for Spanish: "tuvimos" → "tener", offsets, 401, 413, 422 | P2-005 tests in the gate (pytest 57) | met |
| Lexicon import idempotency and malformed-file rejection | P2-002 tests; also run locally: second `lexicon:import` 0 inserted, 0 updated | met |
| Engine unit tests | P2-003, 33 tests | met |
| Gloss cache holds no `userId`; schema-failing gloss output not cached | P2-002 tests | met |
| Zod boundary tests for every new contract schema | P2-001, contracts 301 tests | met |
| `knownRatio` and token status unit tests | P2-003 (engine) and P2-006 (ingestion and route tests) | met |
| Review queue order and the daily new limit | P2-004 route tests, including the reset on the next UTC day | met |
| Two-user isolation for enrollments, learner items, reviews, progress, articles, words | P2-002 repositories; P2-004 and P2-006 routes (another user's item or article returns `404` and stays unchanged) | met |
| Demo story through the UI on desktop against the real local API | Agent-run real-API pass below; **H3 (UI, desktop) by `extensa-io` pending** | **pending** |
| Report records ingestion time for a 1,500-word article and the Spanish lexicon size; lists every deferred item | "Numbers", "Deviations" | met |
| Phase report and `STATUS.md` per AGENTS.md | This document; `STATUS.md` row changes to complete only after H3 | pending H3 |
| Verified non-author review and merge evidence for every ticket | "Review and merge evidence" (with recorded exceptions) | met (with exceptions) |

## Real local API pass (agent-run, part of H3)

2026-12-16, `phase/2` at `66531ce`, the developer's running `pnpm dev` (API on `localhost:3001`, lemmatizer on `localhost:8001`, atlas-local), after H2. A local learner `demo-learner@parlot.local` with shared AI access (Bedrock) was created directly in the local database for this run.

| Step | Result |
|---|---|
| Log in | 200 (114 ms) |
| `GET /api/enrollments`, then `POST` `{ es-ES, A2 }` | 200 empty; 201 `path: beginner`, `placementCompletedAt: null` |
| Paste a 93-word Spanish text with a title | 201 (267 ms); `knownRatio` 0.80, 18 new lemmas, 93 words |
| Paste the same text again | 200, same article |
| Library (`sort=recent`) | 200, 1 article |
| Reader detail | 200: 73 known, 18 unknown, 2 ignored (the names Lucía and Marta); "tuvimos" → `tener`, known (A2 baseline) |
| Word lookup `sábado` | 200 (908 ms, gloss generated): "Saturday, a day of the week", `unknown` |
| Add to my reviews | 201, `learning`; the reader then shows `learning` on every occurrence |
| Progress before the session | learning 1, known 0, due today 1, estimated known words 1,000 |
| Review queue (`limit=5`) | 200 (792 ms, four glosses in one batch): the due `sábado`, then four new words by rank |
| Five answers (good, again, easy, hard, good) | 200 each (11–14 ms); due times from the engine (9 min to 8 days) |
| Progress after the session | learning 0, known 5, due today 4, estimated known words 1,005, today's reviews 5 |

H3, owner `extensa-io`: the same story through the UI on desktop. Pending.

## Deviations from the spec and why

Deferred by the hackathon cut (revision 2), deferred, not dropped:

- Area A: placement, gamification and Lorito, Today, the review mode switch and in-context reviews, gamification settings.
- Area B: paste a link, the SSRF guard, feeds and the feeds cron (`CRON_SECRET`), the recommended sort and ranking, similar articles, the `autoEmbed` vector index, "Practice this article".
- Area C: exercise generation, validation and grading, the exercise player, curriculum, learning path, lessons.
- Languages `fr-FR`, `it-IT`, `pt-PT` (pipelines, lexicons, variant rules); they are seeded disabled.
- The stretch AI-graded cloze was not started.

Other deviations:

- **Enrollment level replaces placement** (revision 2): `baselineRank` is the upper bound of the band below the chosen level; `placementCompletedAt` stays `null`.
- **Lexicon has 19,072 entries, not 20,000:** 30,000 Spanish word forms yield 19,072 lemmas after aggregation and filtering (P2-005). C2 holds ranks 16,001 to 19,072.
- **Lexicon build lives in the lemmatizer package** (`lemmatizer.lexicon`), so the Python checks cover it.
- **The `@parlot/engine` link for `apps/server` moved to P2-006.** The graph assigned no ticket to it; P2-006 extended its claim after P2-005 released `workspace-dependencies`, and P2-004 waited for it rather than changing dependencies itself.
- **Legacy synchronous ts-fsrs scheduler (FSRS-6).** ts-fsrs 6 defaults its new asynchronous `DefaultScheduler` to FSRS-7 with a different card shape; the legacy scheduler produces exactly the stored `learnerItems.fsrs` shape. One file-scoped `no-deprecated` exemption in `packages/engine/src/fsrs.ts`.
- **Review policy changed mid-phase** (PR #56): human review is now limited to sensitive paths, so server, database and gateway code outside them can be approved by CodeRabbit. The ticket definitions' review notes predate it.
- **Vercel preview of the lemmatizer** was not run; it is a follow-up (H4), not a gate.

## Decisions

- **Status rules:** `known` at retrievability 0.85 or more; an item decides even below the baseline (a new, unreviewed item is `learning`); without an item, rank at or below the baseline is `known`; lemmas missing from the lexicon are `unknown`. `PROPN`, `NUM`, `PUNCT`, `SYM`, `X` and `SPACE` are `ignored`; `knownRatio` is 0 when no token counts.
- **Daily new-word limit** counts items with `source: review` created since UTC midnight; words added from articles do not use it.
- **Progress counts** use the engine's status rule; due counts and reviews per day are database queries. `estimatedKnownWords` assumes contiguous lexicon ranks.
- **Answer writes:** review events live in a time-series collection, which cannot join a transaction; when the event write fails the handler restores the previous card if the item is unchanged, then returns `500`. Answers are not idempotent, as the contract defines; idempotent retries would need a contract amendment.
- **Engine types** are declared in the engine with the contract enum values, so the engine has no dependency on `@parlot/contracts`.
- **Gloss task:** the `ping` models per provider; at most 50 lemmas per call, glosses of at most 8 words, cached on the shared lexeme without user data.

## Open questions

| Question | Resolution |
|---|---|
| Python function bundle size on Vercel (H4) | Open; not measured this phase |
| wordfreq attribution wording | `data/lexicon/README.md`: wordfreq by Robyn Speer, data under CC BY-SA 4.0 (P2-005) |
| Model for `gloss` | Same per-provider models as `ping`: `gpt-6-luna`, `claude-haiku-5-5`, `us.amazon.nova-micro-v1:0` (P2-002) |
| Contract consumer questions (an `unknown` progress bucket; `source`, `createdAt`, `wordCount` on `ArticleDetail`) | No change requested: the P2-001 approval carries no comment, and `packages/contracts/src` is unchanged since its merge, so the contract shipped as proposed |
| A card answered moments ago counts as `known` (retrievability near 1), so after a first session progress shows every reviewed word as known | Follows the spec's status rule; open product question for the follow-up phase whether recently introduced items should stay `learning` until a later review |

## Environment setup (H2)

Done by the agent on 2026-12-16 against the local database (`localhost`, database `parlot`) only:

- `pnpm py:setup`: environment in sync.
- `pnpm lexicon:build`: 19,072 lemmas, `data/lexicon/es-ES.json` (1.17 MB), 5.1 s.
- `pnpm db:migrate`: 10 indexes across 7 collections.
- `pnpm seed:languages`: 4 languages, `es-ES` enabled.
- `pnpm lexicon:import`: 19,072 inserted; a second run 0 inserted, 0 updated.
- AI source: the local learner has shared access (Bedrock IAM credentials from `.env`).

No preview or production setup was done; production `db:migrate`, `seed:languages`, `lexicon:build`/`lexicon:import` belong to the release (H4).

## Review and merge evidence

From the coordination ledger (`ledger.json`, coordination branch, revision `96f7d2f` or later), checked against GitHub:

| Ticket | PR | Author | Review evidence |
|---|---|---|---|
| P2-001 | #50 | nraboy | GitHub approval by `mikikob-mongodb` on the final head `046381a` (also H1 contract agreement) |
| P2-002 | #52 | mikikob-mongodb | Pre-merge approval only from `MMBazel` (the author's other account, self-approval); post-merge GitHub approval by `extensa-io` on the final head `73934c6` is the review of record |
| P2-003 | #54 | extensa-io | GitHub approval by `nraboy` on the final head `9f11517` |
| P2-004 | #59 | extensa-io | GitHub approval by `mikikob-mongodb` on the final head `f4aa764`; CodeRabbit's changes-requested review applied to the superseded head `9155b29` |
| P2-005 | #57 | mikikob-mongodb | Merged by the author before a qualifying review; pre-merge approval only from `MMBazel`; `extensa-io` approved (relayed from Slack, then a GitHub approval on the final head `9765a94` at 17:43Z) |
| P2-006 | #58 | mikikob-mongodb | GitHub approval by `extensa-io` on the final head `4f628fb` |
| P2-201 | #51 | nraboy | GitHub approval by `extensa-io` on the final head `92050ce` |
| P2-202 | #55 | nraboy | GitHub approval by `extensa-io` on the final head `7603ad2`; CodeRabbit's changes-requested reviews applied to superseded heads |

Exceptions to "verified human non-author review before merge": P2-002 (reviewed after the merge) and P2-005 (merged before review, reviewed after). Both were self-approved from a secondary account first; the identity rule added in PR #56 addresses it. Coordinator acceptance of these exceptions: pending with H3.

## Dependency versions

Node 26.15.0, pnpm 12.29.0, uv 0.13.14; lemmatizer Python 3.12.8 (unchanged).

Added in Phase 2: npm `ts-fsrs` 6.0.1 (`packages/engine`), the workspace link `@parlot/engine` in `apps/server`. Python (lemmatizer): `spacy` 3.8.21, `es_core_news_sm` 3.8.0, `wordfreq` 3.1.1 (lexicon build only). Resolved in the lemmatizer environment: FastAPI 0.167.0, Starlette 1.10.0, pydantic 2.14.4, uvicorn 0.56.0, httpx 0.29.0, httpx2 2.18.1. Local database image `mongodb/mongodb-atlas-local:9.0.9`. Exact resolutions in `pnpm-lock.yaml` and `services/lemmatizer/uv.lock`.

## Numbers

| Measure | Value |
|---|---|
| Vitest | 81 files, 1,160 tests, 9.2 s (local, `66531ce`) |
| Tests by package | contracts 301, db 114, ai 56, engine 33, server 252, web 404 |
| pytest | 57 tests, 1.2 s |
| Tests by step | 743 (end of Phase 1) → 840 (P2-001) → 924 (P2-002) → 1,004 (P2-201) → 1,037 (P2-003) → 1,160 (`66531ce`) |
| Spanish lexicon | 19,072 lemmas, 1.17 MB; bands A1 1,000, A2 1,000, B1 2,000, B2 4,000, C1 8,000, C2 3,072 |
| Lexicon build | 4.6 s (P2-005), 5.1 s (H2 run), Apple silicon |
| Lexicon import | 19,072 entries in 1.1 s (`pnpm lexicon:import` wall time) |
| Ingestion, 1,500-word text (P2-006, real lemmatizer, local) | 339 ms first call (model load), 64 ms new text with the model loaded, 6 ms for the same text from another user (cached analysis) |
| Real API pass (local) | paste 93 words 267 ms; word lookup with gloss generation 908 ms; queue with four glosses 792 ms; answers 11–14 ms; progress 12–14 ms |

## Follow-ups

- H4 (owner `extensa-io`): lemmatizer on a Vercel preview and its bundle size; after release, production `db:migrate`, `seed:languages`, `lexicon:build` and `lexicon:import`.
- Product question on `known` right after a review (see "Open questions").
- CodeRabbit skips automatic reviews on this repository (fewer than 10 stars) and hit its free review limit; reviews need a manual `@coderabbitai review` until the plan or settings change.
- A stale `__pycache__` after a rebase made pytest import an old `app.py`; delete `services/lemmatizer/**/__pycache__` when that happens.
- Keep the path rules in `scripts/coordination/src/review-policy.ts` and `.coderabbit.yaml` identical (no automated check).
- Remove the local `demo-learner@parlot.local` account when it is no longer needed.
