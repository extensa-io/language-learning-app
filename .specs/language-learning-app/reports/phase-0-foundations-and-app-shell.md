# Phase 0 report — Foundations and app shell

- Phase spec: `.specs/language-learning-app/phases/phase-0-foundations-and-app-shell.md`
- Ticket graph: `.specs/language-learning-app/phases/phase-0-foundations-and-app-shell-tickets.md` (revision 4)
- Integration branch: `phase/0` at `118a392` (PR #21 merge), 2026-12-14
- Coordinator: `extensa-io` (closeout ticket P0-008)
- Status: complete. H3 verified and review exceptions accepted by `extensa-io` on 2026-12-14.

## What was built

| Ticket | Scope | PR(s) | Merge |
|---|---|---|---|
| P0-001 | pnpm workspace scaffold (strict TypeScript, ESLint strict type-checked, Prettier, Vitest, Python tooling, `pnpm check`), docker-compose atlas-local, `.env.example`; `@parlot/contracts` `Result`/error codes and `HealthResponse` with fixtures and boundary tests | #4, #5 | `961f14d`, `ee039fb` |
| P0-002 | `apps/server`: Zod env schema with redacted failures, `AppError` and error-to-HTTP mapping, `buildApp(deps)`, `GET /api/health` with a 1 s abortable ping, redacting logger, `listen` entry on 3001 with single-run shutdown; `packages/db`: cached client (pool 10), empty index registry, `pnpm db:migrate` | #12 | `db7daa0` |
| P0-003 | `services/lemmatizer`: FastAPI `GET /api/lemmatize/health` behind a bearer token (constant-time compare, 16-character minimum, docs routes off), pydantic settings reading the root `.env`, `api/lemmatize.py` | #14 | `316c0bc` |
| P0-004 | `apps/web`: Vite, React, React Router, TanStack Query, Tailwind v4 tokens for light and dark, Inter and Literata, shadcn/ui components, theme toggle applied before first paint, responsive shell (tab bar below `lg`, sidebar from `lg`), not-found page, PWA manifest and app-shell service worker | #15 | `f46504c` |
| P0-005 | Typed API client (`apiRequest`, every response parsed with contract schemas, `invalid_response`/`network_error` client codes), Home status card with five states, development-only MSW mocks that cannot reach a production build | #18 | `f9582b2` |
| P0-006 | GitHub Actions workflow running `pnpm check` with an atlas-local service container on pull requests and pushes to `main` and `phase/<n>` | #17 | `6d08567` |
| P0-007 | Vercel deployment as one project: SPA from `apps/web/dist`, Fastify function `api/index.ts`, Python function `api/lemmatize.py`, rewrites and SPA fallback, region `iad1` | #21 | `118a392` |
| P0-009 | API env schema requires the same 16-character `LEMMATIZER_TOKEN` minimum as the lemmatizer | #20 | `78b66ca` |

Process PRs into `phase/0`: #8 (contract baseline pin), #9/#10/#11 (graph revision 3), #16 (CodeRabbit approval flow), #19 (graph revision 4).

## Acceptance criteria

| Criterion | Evidence | State |
|---|---|---|
| `pnpm check` passes locally and in CI | Local on `118a392`: exit 0 in 20 s. CI "Check" run success on `118a392`, `78b66ca`, `6d08567` | met |
| Scope tests exist and pass in the gate | Vitest 28 files / 279 tests, pytest 16 tests; env, health (real atlas-local, unreachable and stalled database), error handler, logger redaction, lemmatizer auth, status card states, layout widths, theme, API client mappings | met |
| Preview API health `ok`/`db: ok`; lemmatizer 200/401 | `phase/0` preview, see below; H3 | met |
| Preview shell loads, status card ok, deep links, Android install | Shell and deep link verified by HTTP; status card and Android install verified by `extensa-io` (H3) | met |
| WCAG AA contrast in both themes | Table below, computed from `tokens.css` by `tokens.test.ts` | met |
| Phase report written | This document | met |
| Verified human non-author review and merge evidence; person verifies preview | Preview verified end to end by `extensa-io` (H3). Review: see "Review and merge evidence"; deviations listed there, accepted by the coordinator | met (with accepted exceptions) |
| `STATUS.md` complete only with evidence | Set to complete after H3 and the coordinator's acceptance of review exceptions | met |

## Preview verification (agent-run, part of H3)

`phase/0` preview `https://parlot-if9hdekzy-nestor-extensaios-projects.vercel.app` (Vercel Git build of `118a392`), 2026-12-14:

| Check | Result |
|---|---|
| `GET /api/health` | 200 `{"status":"ok","version":"118a392","db":"ok"}` (Atlas M10) |
| `GET /api/nope` | 404 `{"code":"not_found","message":"Not found."}` |
| `GET /api/lemmatize/health`, no token | 401 `{"detail":"Unauthorized"}` |
| `GET /api/lemmatize/health`, bearer token | 200 `{"status":"ok"}` |
| `GET /` | 200, app shell HTML |
| `GET /review/deep/link` | 200, app shell HTML (SPA fallback) |
| `/manifest.webmanifest`, `/sw.js` | 200, manifest names Parlot; service worker served |

H3, owner `extensa-io`: status card ok in a browser, Chrome on Android offers installation, end-to-end sign-off. Reported as passing by `extensa-io` on 2026-12-14.

## WCAG AA contrast

Computed from `apps/web/src/styles/tokens.css` by `src/styles/tokens.test.ts` (text 4.5:1, non-text 3:1); the test fails if any pair drops below its threshold.

| Pair | Light | Dark |
|---|---|---|
| Body text on background | 17.85 | 19.28 |
| Muted text on background | 7.58 | 7.87 |
| Muted text on muted surface | 6.92 | 5.71 |
| Text on card | 17.85 | 17.06 |
| Primary button text | 5.78 | 9.65 |
| Primary-colored link text | 5.02 | 9.65 |
| Secondary button text | 16.30 | 13.98 |
| Highlight / warning text | 11.10 | 11.10 |
| Danger button text | 5.41 | 7.93 |
| Success text | 5.78 | 9.65 |
| Info text on info fill | 7.34 | 11.68 |
| Text on unknown-word fill | 15.56 | 13.64 |
| Focus ring (3:1) | 3.49 | 9.65 |
| Unknown-word underline (3:1) | 3.19 | 12.08 |
| Learning-word underline (3:1) | 3.68 | 7.93 |
| Input border (3:1) | 4.76 | 4.24 |

## Deviations from the spec and why

- **Text on brand fills is dark slate, not white.** White on parrot green `#1F9D55` is 3.49:1 and fails AA; dark slate `#020617` is 5.78:1. Green text uses a darker `--primary-text` (`#15803D`, 5.02:1).
- **TypeScript 6.0.3, not 7.** `typescript-eslint` 8.75 supports `typescript <6.1.0`.
- **API function is pre-bundled during the Vercel build** (`pnpm build:vercel` → esbuild → `api/_bundle.mjs`, with `api/index.ts` replaced by a re-export inside the build container only). Workspace packages export raw `.ts`; Vercel compiled them to `.js` and the `exports` paths no longer resolved at runtime (`ERR_MODULE_NOT_FOUND`).
- **`api/tsconfig.json` is standalone.** Vercel's Node builder removes `emitDeclarationOnly` only from the top-level config; inherited through `extends` it survived, TypeScript emitted declarations only, and the build crashed (`Cannot read properties of undefined (reading 'text')`).
- **P0-009 added in graph revision 4** to align the API's `LEMMATIZER_TOKEN` minimum with the lemmatizer's 16 characters (follow-up to a review finding on PR #14).
- **Preview and production share configuration** (same `parlot` database and production `APP_ORIGIN`), decided by `extensa-io`.
- **Vercel builds only `main` and `phase/<n>`** (ignored-build-step in project settings); ticket branches get no automatic preview. Ad-hoc previews use `vercel deploy` without `--prod`.

## Decisions

- Node 26 Active LTS (`.nvmrc`, `engines >=26 <27`), pnpm 12.29.0; Python 3.12 with uv.
- Workspace packages export TypeScript source; `tsc --build` emits declarations only to `dist/`.
- Default exports banned except `api/**` and config files.
- Response schemas are non-strict Zod objects: unknown fields are stripped.
- Health ping aborts after 1 s so a stalled database cannot hold pool connections; `serverSelectionTimeoutMS: 5000`.
- Logger redaction at top level, one level deep and under `req.headers`; request logs omit query strings.
- `MONGODB_URI` validated by the driver's own parser inside the Zod boundary.
- Lemmatizer reads `LEMMATIZER_TOKEN` from the root `.env` through pydantic settings (`env_file`), so `pnpm dev` and Vercel use the same source.
- Layout switches at `lg` (1024px) via `matchMedia`; theme applied by an inline pre-paint script.
- PWA precaches the app shell only; `/api/` is excluded from the navigation fallback.
- MSW mocks are development-only; a production build that kept the mock branch fails instead of shipping the worker.
- CI uses the same `pnpm check` and the same atlas-local image as local development.
- Vercel adapter builds the app once per instance; health `version` is the 7-character deployment commit SHA.

## Open questions

| Question | Resolution |
|---|---|
| One Vercel project for SPA, Fastify and Python? | Yes. Project `parlot` serves all three; no two-project fallback. |
| Node Active LTS and Python 3.12 on Vercel | Node runtime `nodejs26.x`; Python 3.12 from the lemmatizer's `requires-python`, installed via root `requirements.txt` (`./services/lemmatizer`). |
| Repository owner and visibility; who creates Atlas and Vercel | `extensa-io` personal account; product repo public, coordination tracker private. `extensa-io` created Atlas (M10) and Vercel (H2). |
| Preparation before kickoff | Moot; Phase 0 started 2026-12-11, after the 10 December kickoff. |

## Review and merge evidence

From the coordination ledger (`ledger.json`, coordination branch, revision `255d89f` or later):

| Ticket | PR | Author | Review evidence |
|---|---|---|---|
| P0-001 | #5 | extensa-io | Merged by non-author `nraboy`; H1 contract agreement recorded before schema coding |
| P0-002 | #12 | mikikob-mongodb | Merged by the author before review; post-merge written approval by `nraboy` on the final head |
| P0-003 | #14 | nraboy | Approved by `extensa-io` on the exact head (coordinator override of a self-review concern for one commit); ledger hand correction |
| P0-004 | #15 | extensa-io | CodeRabbit approval (risk minimal) withdrawn two minutes before merge for a stale assessment; accepted by the coordinator |
| P0-005 | #18 | extensa-io | CodeRabbit approval on the exact head (risk minimal) |
| P0-006 | #17 | mikikob-mongodb | Approved by `extensa-io` on the final head; ledger hand correction (reviewer differed from the handoff) |
| P0-007 | #21 | extensa-io | Merged by non-author `nraboy`; no GitHub approval submitted |
| P0-009 | #20 | extensa-io | Merged by non-author `nraboy`; no GitHub approval submitted; ledger hand correction |

Deviation from the acceptance criterion "verified human non-author review": P0-004 and P0-005 relied on CodeRabbit under the risk-based policy (non-sensitive web paths); P0-002, P0-007 and P0-009 have no formal pre-merge GitHub approval (non-author merge or post-merge written approval instead). These are recorded as they happened. Coordinator `extensa-io` accepted them as satisfying the criterion on 2026-12-14. P0-008 (#22) was approved by `mikikob-mongodb` on its final head and merged as `940f818`.

## Dependency versions

Node 26.15.0, pnpm 12.29.0, Python 3.12.8, uv 0.13.14, `mongodb/mongodb-atlas-local` 9.0.9.

npm: typescript 6.0.3, typescript-eslint 8.75.0, eslint 10.16.0, prettier 3.10.2, vitest 5.1.2, tsx 4.23.15, zod 4.6.7, mongodb 7.10.0, fastify 5.12.8, react 19.3.1, react-router 8.5.4, @tanstack/react-query 5.108.7, vite 8.4.2, tailwindcss 4.3.5, vite-plugin-pwa 2.0.0, msw 3.0.10, jsdom 31.1.0, esbuild 0.28.2 (root, added in P0-007). Exact resolutions in `pnpm-lock.yaml`.

Python: fastapi 0.167.0, pydantic 2.14.4, pydantic-settings 2.16.4, uvicorn 0.56.0, ruff 0.17.7, mypy 2.4.1, pytest 9.2.0, httpx 0.29.0 (`uv.lock`).

GitHub Actions: `actions/checkout@v7`, `actions/setup-node@v7`, `pnpm/action-setup@v6`, `astral-sh/setup-uv@v10.4.2`.

## Numbers

| Measure | Value |
|---|---|
| Vitest | 28 files, 279 tests, 7.9 s (local, `118a392`) |
| pytest | 16 tests, 0.34 s |
| Full `pnpm check` | 20 s local; CI about 2 minutes |
| Tests by phase step | 58 (P0-001) → 154 (P0-002) → 212 (P0-006 base) → 277 (P0-005) → 279 (P0-009) |
| Web precache | 16 entries, 826.51 KiB |
| Main JS chunk | 560 kB (175.6 kB gzip) |
| Health with database unreachable | `db: down` within the 1 s budget (about 1.1 s end to end locally) |
| Preview `/api/health` | 2.38 s first request (cold start), then 0.19–0.22 s over five warm requests |
| Preview lemmatizer health | 0.21 s warm |

## Follow-ups

- **H4** (owner `extensa-io`): after the release to `main`, the production deploy serves the same endpoints. Not a completion prerequisite.
- Tests for the Vercel adapter and bundle step (CodeRabbit minor finding on PR #21).
- Stock shadcn destructive dropdown-item text is 3.73:1; switch it to a dark danger text token before any destructive menu item ships.
- A local `vercel build` sets `VERCEL=1` and rewrites `api/index.ts`; restore it afterwards.

## Article capture

Not applicable: the project is not documented as an article series (confirmed by `extensa-io`, 2026-12-14).
