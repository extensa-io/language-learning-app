# Phase 2 ticket graph

- Phase spec: `.specs/language-learning-app/phases/phase-2-reviews-reading-practice-and-lessons.md` (revision 2, hackathon cut) · Integration branch: `phase/2` from `pending`
- Approved by: `extensa-io` · Approval evidence: scope cut approved by `extensa-io` in team Slack on 2026-12-15 UTC (relayed by `mikikob-mongodb`); this graph is approved through the review of its pull request · Revision: 1
- Ticket definitions: `.specs/language-learning-app/tickets/phase-2/`. Mutable claims, owners, lifecycle, blockers, branches and PR references live only in the coordination ledger.
- Staffing: web tickets use the `P2-2xx` range and are taken by `nraboy` by team agreement (a staffing choice, not path ownership; any confirmed developer may still claim them). Backend tickets use `P2-0xx`.

| ID | Kind | Pri | Depends on | Scope | Reserved paths/resources |
|---|---|---|---|---|---|
| **P2-001** Contracts + Phase 2 npm dependencies | contract | 1 | — | `languages.ts`, `enrollments.ts` (with `level`), `reviews.ts`, `progress.ts`, `articles.ts` (text only), `words.ts`, lemmatize request/response in `lemmatizer.ts`; valid/invalid tests, validated fixtures, endpoint behavior reference. Installs `ts-fsrs`; adds the `seed:languages`, `lexicon:build` and `lexicon:import` script lines. | `packages/contracts/src`, `packages/contracts/README.md`, `package.json`, `packages/engine/package.json`, `pnpm-lock.yaml`, **`workspace-dependencies`** |
| **P2-002** Learning data layer, glosses, lemmatizer client | implementation | 2 | P2-001 | Schemas, repositories and indexes for `languages`, `lexemes`, `enrollments`, `learnerItems`, `reviews` (time series, created by migrate), `articles`, `articleAnalyses`; `seed:languages`; `lexicon:import`; `GET /api/languages`; TypeScript lemmatizer client; `gloss` gateway task and batch gloss filling; the `learn` route plugin with empty `reviews` and `articles` sub-plugins registered in `app.ts`. | `packages/db/src`, `packages/ai/src`, `apps/server/src/app.ts`, `apps/server/src/test-support.ts`, `apps/server/src/lib`, `apps/server/src/learn/routes.ts`, `apps/server/src/learn/languages.ts`, `apps/server/src/learn/glosses.ts`(+test), `apps/server/src/learn/reviews/routes.ts`, `apps/server/src/learn/articles/routes.ts`, `scripts/seed-languages.ts`, `scripts/lexicon` |
| **P2-003** Engine | implementation | 2 | P2-001 | Pure `packages/engine`: ts-fsrs wrapper (`newCard`, `applyRating`, `retrievability`), `lemmaStatus`, `verdictToRating`, `baselineRankForLevel`, `pathForLevel`, `knownRatio`. | `packages/engine/src`, `packages/engine/tsconfig.json`, `packages/engine/vitest.config.ts` |
| **P2-005** Lemmatizer + Spanish lexicon build | implementation | 3 | P2-001 | `POST /api/lemmatize` for `es-ES` (`es_core_news_sm`, lazy load, tagger/lemmatizer/sentences only, 401/413/422); `lemmatizer.lexicon` build with wordfreq per design.md; wordfreq attribution. | `services/lemmatizer`, `api/lemmatize.py`, `data/lexicon/README.md`, `README.md`, `.gitignore`, **`workspace-dependencies`** |
| **P2-004** Enrollments, reviews, progress API | implementation | 3 | P2-002, P2-003 | `POST`/`GET /api/enrollments` (level → baseline and path), `GET /api/learn/:lang/reviews/queue` (flashcards; fills missing glosses), `POST /api/learn/:lang/reviews`, `GET /api/learn/:lang/progress`. | `apps/server/src/learn/reviews`, `packages/db/src/repositories/enrollments.ts`(+test), `packages/db/src/repositories/learnerItems.ts`(+test), `packages/db/src/repositories/reviews.ts`(+test) |
| **P2-006** Articles and words API | implementation | 3 | P2-002, P2-003 | Pasted-text ingestion (normalize, hash, per-owner dedupe, lemmatize, `articleAnalyses` cache); `POST`, `GET` (recent), `GET :id` (token status, `knownRatio`), `DELETE :id` articles; `GET /api/learn/:lang/words/:lexemeId`; `POST /api/learn/:lang/items`. | `apps/server/src/learn/articles`, `packages/db/src/repositories/articles.ts`(+test), `packages/db/src/repositories/articleAnalyses.ts`(+test) |
| **P2-201** Web: enroll, review, progress | implementation | 2 | P2-001 (final real-API review needs P2-004) | Onboarding language cards with level picker, flashcard review session, progress page, Learn navigation and language switcher (frontend specs 06 enrollment part, 08, 10, 11). | `apps/web/src/features/learn`, `apps/web/src/mocks`, `apps/web/src/routes`, `apps/web/src/layout/navigation.ts`, `apps/web/src/test` |
| **P2-202** Web: library and reader | implementation | 3 | P2-201 (final real-API review needs P2-006) | Add-text dialog, library list (Recent), reader with token statuses, known-words meter, word popover and "Add to my reviews", delete article (frontend specs 12 text part, 14, 15, 16 delete part). | `apps/web/src/features/library`, `apps/web/src/features/reader`, `apps/web/src/mocks`, `apps/web/src/routes`, `apps/web/src/layout/navigation.ts`, `apps/web/src/test` |
| **P2-007** Phase closeout | closeout | 9 | P2-001 … P2-006, P2-201, P2-202, H2, H3 | Phase report (deviations list the deferred scope), `STATUS.md` phase row, link to this graph. | `.specs/language-learning-app/reports/phase-2-reviews-reading-practice-and-lessons.md`, `.specs/language-learning-app/STATUS.md`, this document (coordinator `extensa-io`) |

## Concurrency

- P2-001 runs alone; it holds `workspace-dependencies`, every changed manifest and the root script lines.
- After P2-001 merges, **P2-002, P2-003, P2-005 and P2-201 run in parallel** (disjoint reservations: `packages/db`/`packages/ai`/server wiring, `packages/engine`, `services/lemmatizer`, `apps/web`). P2-005 is the only post-contract holder of `workspace-dependencies` (Python manifests); no other ticket changes dependencies.
- After P2-002 and P2-003 merge, **P2-004 and P2-006 run in parallel**: P2-002 pre-registers their sub-plugins, so each works only inside its own `apps/server/src/learn/<area>` directory and its own repository files, and neither edits `app.ts`, `indexes.ts` or `packages/db/src/index.ts`.
- P2-201 and P2-202 both reserve `apps/web/src/mocks`, `routes`, `layout/navigation.ts` and `test`, so they run one after the other (same developer). Both build on MSW first; final review needs the real local API.
- Critical path: P2-001 → P2-002 → P2-004 / P2-006 → final real-API review of P2-201 / P2-202.

## Human checkpoints

- **H1 — Contract agreement** (P2-001): `nraboy` (web consumer) agrees on the contract in the P2-001 PR review. If `nraboy` authors P2-001, the coordinator names another non-author.
- **H2 — Local data setup** (blocks demo verification), owner: the developer running the demo: `pnpm py:setup`, `pnpm lexicon:build` (Spanish), `pnpm db:migrate`, `pnpm seed:languages`, `pnpm lexicon:import` against the local database; an AI source (shared key enabled or a BYOK key) for glosses.
- **H3 — Demo story end to end**, owner `extensa-io`: the revision 2 demo story through the UI on desktop against the real local API.
- **H4 — Preview and production follow-up** (not a completion prerequisite): lemmatizer on the Vercel preview, bundle size, production migrate and seeds.

## Coverage

| Spec item (revision 2) | Ticket / checkpoint |
|---|---|
| Core contract (languages, enrollments with level, lemmatizer HTTP boundary) | P2-001 |
| Area A and B contracts (reviews, progress, articles text-only, words) | P2-001 |
| Language registry, `seed:languages`, `GET /api/languages` | P2-002 |
| Lemmatizer endpoint (`es-ES`) and pytest | P2-005 |
| Lemmatizer TypeScript client | P2-002 |
| Lexicon build (Spanish), attribution | P2-005 |
| Lexicon import and its tests | P2-002 |
| `gloss` task, cache, failure handling, cache tests | P2-002 |
| Engine and engine unit tests, level → baseline | P2-003 |
| Enrollments routes | P2-004 |
| Learner items and `reviews` event writer, indexes | P2-002 (repositories, indexes), P2-004 (rating application) |
| Review queue, answers, progress and their tests | P2-004 |
| Text ingestion, articles, words, items, `knownRatio` and token status tests | P2-006 (status rules in P2-003) |
| Isolation tests with two users | P2-002 (repositories), P2-004, P2-006 (routes) |
| Enrollment with level, review session, progress, Learn navigation | P2-201 |
| Library (Recent), add-text dialog, reader, delete | P2-202 |
| AC `pnpm check` | every ticket; P2-007 on `phase/2` |
| AC demo story on desktop, real local API | H2, H3 |
| AC report numbers (ingestion time, lexicon size, deferred list) | P2-005 and P2-006 evidence; P2-007 |
| AC report, `STATUS.md` | P2-007 |
| Deferred items | follow-up phase; listed in the P2-007 report |

## Review needs

- Human non-author review required (sensitive paths or dependencies): P2-001 (manifests, lockfile), P2-002 (`apps/server`, `packages/db`, migrations, `packages/ai`), P2-004 and P2-006 (`apps/server`, `packages/db`, isolation), P2-005 (Python dependencies, `api/`).
- Eligible for qualifying CodeRabbit approval: P2-003 (pure engine package), P2-201, P2-202 (name CodeRabbit as the reviewer at handoff).
- P2-007 metadata is excluded from CodeRabbit; it needs human review.

## Decisions and open questions

- **Hackathon cut (spec revision 2):** one Spanish demo story; placement, gamification, Today, in-context reviews, links, feeds, similar articles, all of Area C and the other three languages are deferred, not dropped.
- **Enrollment level replaces placement:** the learner picks a starting level; `baselineRank` is the upper bound of the band below it (A1 0, A2 1,000, B1 2,000, B2 4,000, C1 8,000).
- **Dependency ownership:** P2-001 installs `ts-fsrs` and adds every new root script line, so no later npm change is needed. P2-005 owns the Python dependency changes (`spacy`, the `es_core_news_sm` model, `wordfreq`) under `workspace-dependencies`.
- **Lexicon build location:** inside the lemmatizer package (`lemmatizer.lexicon`) so Ruff, mypy strict and pytest cover it without editing the root Python scripts; `pnpm lexicon:build` runs it through uv.
- **Pre-registration:** P2-002 registers the `learn` plugin and empty `reviews` and `articles` sub-plugins and exports every Phase 2 repository and schema module, so P2-004 and P2-006 run in parallel without touching shared registries. P2-002 also ships the repository functions both need (lexemes by id and by lemma, learner items by lexeme ids); each later ticket may extend only its own repository files.
- **Contract baseline:** pinned in each dependent ticket after P2-001 merges.
- **Open:** Python function bundle size on Vercel (H4); wordfreq attribution wording (P2-005); model choice for `gloss` (P2-002, recorded in its ticket).
- **Checkpoint owners:** H1 `nraboy`; H2 the demo runner; H3, H4 and closeout `extensa-io`.

## Phase report

`.specs/language-learning-app/reports/phase-2-reviews-reading-practice-and-lessons.md` (P2-007).
