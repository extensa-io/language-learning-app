# Phase 3 ticket graph

- Phase spec: `.specs/language-learning-app/phases/phase-3-hardening-and-demo-readiness.md` (revision 2, hackathon cut) · Integration branch: `phase/3` from `pending`
- Approved by: `extensa-io` · Approval evidence: scope cut and graph approved by `extensa-io` in the agent planning session on 2026-12-16 UTC; this graph is approved through the review of its pull request · Revision: 2 (P3-008 Portuguese and German reading, spec revision 3, approved by `extensa-io` in the agent session on 2026-12-17 UTC; approved through the review of the revision pull request into `phase/3`)
- Ticket definitions: `.specs/language-learning-app/tickets/phase-3/`. Mutable claims, owners, lifecycle, blockers, branches and PR references live only in the coordination ledger.
- Staffing: web tickets use the `P3-2xx` range and are taken by `nraboy` by team agreement (a staffing choice, not path ownership). Backend tickets use `P3-0xx`.

| ID | Kind | Pri | Depends on | Scope | Reserved paths/resources |
|---|---|---|---|---|---|
| **P3-001** Dependencies and audit | coordination | 1 | — | Axe test library for `apps/web`; root `seed:demo` script line; `pnpm audit` and `uvx pip-audit` with fixes or documented findings. | every workspace `package.json`, `pnpm-lock.yaml`, `services/lemmatizer/pyproject.toml`, `services/lemmatizer/uv.lock`, **`workspace-dependencies`** |
| **P3-002** Rate limits | implementation | 2 | — | Per-user limits: AI-backed routes 30/min (word lookup, review queue, AI test), ingestion 10/min; typed `rate_limited`; threshold, reset and per-user tests. | `apps/server/src/lib/rate-limits.ts`, `apps/server/src/learn/articles/routes.ts`, `apps/server/src/learn/reviews/queue.ts`, `apps/server/src/me/ai.ts` |
| **P3-003** Errors, logging and redaction | implementation | 2 | — | Route error-path audit; structured request logs with request id, user id, route and latency; redaction tests for every Phase 1 and 2 secret-bearing field. | `apps/server/src/app.ts`, `apps/server/src/logger.ts`, `apps/server/src/errors.ts` |
| **P3-004** Indexes and invariant audit | implementation | 2 | — | `explain` on the review queue and article list with no collection scans; index fixes; invariant-to-test table; tests for gaps. | `packages/db/src/indexes.ts`, `packages/db/src/explain.test.ts`, `apps/server/src/invariants.test.ts` |
| **P3-005** Demo seed | implementation | 3 | P3-001 | `pnpm seed:demo`: one Spanish reader learner with original articles, items and reviews; idempotent; no other user touched. | `scripts/seed-demo.ts`, `packages/db/src/seedDemo.ts` |
| **P3-006** README Hackathon notes | implementation | 3 | P3-001 | Tools, models, harnesses and services from the repository; team-written learnings placeholders. | `README.md` |
| **P3-201** Web states and copy | implementation | 2 | — | Loading, empty and error states (including `rate_limited`) on every screen; copy review; error-state tests. | `apps/web/src/features`, `apps/web/src/components` |
| **P3-202** Web accessibility and responsive | implementation | 3 | P3-001, P3-201 | Axe checks on every existing screen; focus management; focus rings; responsive QA and fixes at five widths. | `apps/web/src/features`, `apps/web/src/components`, `apps/web/src/test` |
| **P3-203** Web performance and PWA | implementation | 3 | — | Route-level code splitting; bundle sizes; icon and theme color in both themes. | `apps/web/src/routes`, `apps/web/public`, `apps/web/vite.config.ts` |
| **P3-008** Portuguese and German reading | implementation | 3 | — | Enable `pt-PT` and `de-DE` for reading and reviews: spaCy `pt_core_news_sm` and `de_core_news_sm` in the lemmatizer, lexicon builds from wordfreq, registry enabled (`de-DE` added); per-language lemmatizer and lexicon tests; real local API check per language. | `services/lemmatizer`, `packages/db/src/seedLanguages.ts`, **`workspace-dependencies`** |
| **P3-007** Phase closeout | closeout | 9 | all tickets, H1 to H5 | Phase report, `STATUS.md` row, link to this graph, corrected production URL in the Phase 1 report. | `.specs/language-learning-app/reports/phase-3-hardening-and-demo-readiness.md`, `.specs/language-learning-app/STATUS.md`, this document, `.specs/language-learning-app/reports/phase-1-accounts-and-ai-access.md` (coordinator `extensa-io`) |

Each ticket also reserves its own ticket file. A file reservation covers the test files beside it.

## Concurrency

- P3-001, P3-002, P3-003, P3-004, P3-201 and P3-203 run in parallel from the start: their reservations are disjoint (manifests; four route files; `app.ts`, `logger.ts`, `errors.ts`; `packages/db` indexes and two new test files; `apps/web` features and components; `apps/web` routes, public and Vite config).
- P3-005 and P3-006 start after P3-001 merges (script line; final dependency list).
- P3-202 starts after P3-001 (axe library) and P3-201 (same web directories) merge.
- P3-008 (revision 2) runs in parallel with P3-202 and P3-203: its reservations (`services/lemmatizer`, `seedLanguages.ts`, `workspace-dependencies`) overlap no active claim.
- Critical path: P3-001 → P3-005 → H4; P3-201 → P3-202 → H5.

## Human checkpoints

- **H1 — Contract baseline** (owner `nraboy`, web consumer): agree in this graph's pull request review that no contract changes are needed (`rate_limited` already exists with status 429).
- **H2 — Ledger migration** (owner `extensa-io`): migrate the coordination ledger configuration to Phase 3 (human-controlled, history preserved) and register these definitions before any claim.
- **H3 — README learnings** (owner: the team): write "What went well" and "Lessons learned".
- **H4 — Demo seed on an isolated database** (owner `extensa-io`): run `pnpm seed:demo` against an isolated preview or test database.
- **H5 — Phase preview** (owner `extensa-io`): the revision 2 demo gate on the `phase/3` preview, the admin users view, PWA install and launch on Android, and first-load timing on a mid-range Android device.

## Coverage

| Spec item (revision 2) | Ticket / checkpoint |
|---|---|
| Platform 1 rate limits; Platform 8 rate-limit tests | P3-002 |
| Platform 2 index review (review queue, article list) | P3-004 |
| Platform 3 invariant audit | P3-004 (table and tests), P3-007 (report) |
| Platform 4 error and logging audit; Platform 8 redaction tests | P3-003 |
| Platform 5 `seed:demo`; Platform 8 seed tests | P3-001 (script line), P3-005, H4 |
| Platform 6 README Hackathon notes | P3-006, H3 |
| Platform 7 dependency audit | P3-001 |
| Experience 1 states; Experience 5 copy; Experience 7 error-state tests | P3-201 |
| Experience 2 accessibility; Experience 3 responsive; Experience 7 axe tests | P3-001 (library), P3-202 |
| Experience 4 performance (splitting, bundle sizes); Android first load | P3-203, H5 |
| Experience 6 PWA (icon, theme color; Android install) | P3-203, H5 |
| Contract baseline agreement | H1 |
| AC `pnpm check` | every ticket; P3-007 on `phase/3` |
| AC demo gate and admin view on the phase preview | H5 |
| AC report, `STATUS.md`, review evidence | P3-007 |
| Portuguese and German reading (spec revision 3) | P3-008; production lexicons at release |
| Deferred items | follow-up phase; listed in the P3-007 report |

## Review needs

- Human non-author review required (sensitive paths or dependencies): P3-001 (manifests, lockfiles), P3-008 (Python dependencies), P3-003 (request hooks and logging of secrets), P3-004 (index definitions), P3-007 (metadata excluded from CodeRabbit).
- Eligible for qualifying CodeRabbit approval: P3-002, P3-005, P3-006, P3-201, P3-202, P3-203 (name CodeRabbit as the reviewer at handoff), unless a change touches a sensitive path.

## Decisions and open questions

- **Hackathon cut (spec revision 2):** harden what Phase 2 shipped; items that depend on deferred features are deferred with them.
- **No contract amendment:** `rate_limited` and its 429 status exist since Phase 0 (pending H1).
- **`pip-audit` through `uvx`:** no new Python dependency.
- **Invariants for deferred features** (SSRF guard, cron secrets, vector search pre-filter, validated generated content) are marked deferred in the audit table rather than implemented.
- **Open:** which mid-range Android device is used for H5 timings (owner `extensa-io`).
- **Checkpoint owners:** H1 `nraboy`; H2, H4, H5 and closeout `extensa-io`; H3 the team.

## Phase report

`.specs/language-learning-app/reports/phase-3-hardening-and-demo-readiness.md` (P3-007).
