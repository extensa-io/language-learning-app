# Phase 0 ticket graph

- Phase spec: `.specs/language-learning-app/phases/phase-0-foundations-and-app-shell.md` · Integration branch: `phase/0` from `9e5064f04cbf298a4470d1f026f003c72fcb8d61`
- Approved by: `extensa-io` · Approval evidence: graph approved in the extensa-io planning session, 2026-12-11 UTC · Revision: 4 (P0-009 added: lemmatizer token minimum aligned in the API env schema and `.env.example`, approved by `extensa-io` 2026-12-14) · Revision 3 (P0-004 breakpoint and tests; P0-005 client error codes, development-only mocks and reserved paths; proposed by `nraboy` in PR #10, approved by `extensa-io` 2026-12-11) · Revision 2: contract baseline pinned to the P0-001 merge `ee039fb` in P0-002 to P0-008, 2026-12-11, `extensa-io`
- Ticket definitions: `.specs/language-learning-app/tickets/phase-0/`. Mutable claims, owners, lifecycle, blockers, branches and PR references live only in the coordination ledger.

| ID | Kind | Pri | Depends on | Scope | Reserved paths/resources |
|---|---|---|---|---|---|
| **P0-001** Workspace scaffold + health/result contracts | contract | 1 | — | Root scripts, `pnpm-workspace.yaml`, `tsconfig.base.json`, ESLint strict type-checked plus default-export ban, Prettier, Vitest; empty `packages/{contracts,db,engine,ai}`, `apps/server`; `apps/web` manifest; lemmatizer uv skeleton (Ruff, mypy strict, pytest) and `py:setup`; full `pnpm check` wiring; `docker-compose.yml`, `db:up`/`db:down`, `.env.example`; `contracts/result.ts` + `health.ts`, valid/invalid tests, validated fixtures, endpoint behavior reference (API health and lemmatizer health). Owns **all Phase 0 npm and Python dependencies**. | root config files, `packages`, `apps/server`, `apps/web/package.json`, `services/lemmatizer`, `docker-compose.yml`, `.env.example`, **`workspace-dependencies`** |
| **P0-002** API foundations | implementation | 2 | P0-001 | `apps/server` env schema, `AppError` + HTTP mapping, error handler, logger redaction, `buildApp`, `GET /api/health` (1 s ping), local listen on 3001; `packages/db` `getClient`, `indexes.ts`, `scripts/db-migrate.ts`; env/health (real + unreachable DB)/error/redaction tests. | `apps/server/src`, `packages/db/src`, `scripts/db-migrate.ts` |
| **P0-003** Lemmatizer health service | implementation | 2 | P0-001 | FastAPI app, pydantic settings, bearer token check, pytest 200/401/wrong token, `api/lemmatize.py`. | `services/lemmatizer/src`, `services/lemmatizer/tests`, `api/lemmatize.py` |
| **P0-004** Web foundation + design system | implementation | 2 | P0-001 | Vite/React/Router/Query, `/api` dev proxy, Tailwind + `tokens.css`, Fontsource + type scale, 15 shadcn components, theme toggle before first paint, responsive layout + `APP_NAME`, not-found page, PWA manifest/icons/app-shell service worker; theme and layout tests; WCAG contrast numbers. | `apps/web/src`, `apps/web/public`, `apps/web/index.html`, `apps/web/vite.config.ts`, `apps/web/tsconfig.json`, `apps/web/components.json` |
| **P0-005** API client + health status card | implementation | 3 | P0-001, P0-004 (real-API final review also needs P0-002) | `src/lib/api.ts` (Result, schema-parsed responses, web-only `invalid_response`/`network_error`, `noContent`), development-only MSW mocks, Home status card with 5 states, MSW tests, real local API verification. | `apps/web/src/lib`, `apps/web/src/features/health`, `apps/web/src/mocks`, `apps/web/src/routes`, `apps/web/src/test`, `apps/web/src/main.tsx` |
| **P0-006** CI workflow | implementation | 2 | P0-001 | GitHub Actions on PR/push: Node LTS, pnpm, Python 3.12 + uv, atlas-local service container, `pnpm check`. | `.github/workflows` |
| **P0-007** Vercel deployment | integration | 4 | P0-002, P0-003, P0-004, H2 | `api/index.ts` adapter, `vercel.json` (`iad1`, rewrites, SPA fallback, output dir), root build/Python runtime wiring, Vercel open questions, preview verification of API/lemmatizer health and deep links. | `api/index.ts`, `vercel.json`, `package.json`, `requirements.txt`, `.vercelignore`, **`workspace-dependencies`** |
| **P0-009** Align the lemmatizer token minimum | implementation | 3 | P0-002, P0-003 | API env schema requires a 16-character `LEMMATIZER_TOKEN` like the lemmatizer; `.env.example` documents it; 15/16 boundary env tests. | `apps/server/src/env.ts`, `apps/server/src/env.test.ts`, `.env.example` |
| **P0-008** Phase closeout | closeout | 9 | P0-001 … P0-007, H1, H3 | Phase report, `STATUS.md` phase row, link to this graph. | `.specs/language-learning-app/reports/phase-0-foundations-and-app-shell.md`, `.specs/language-learning-app/STATUS.md`, this document (coordinator `extensa-io`) |

## Concurrency

- P0-001 runs alone; it holds `workspace-dependencies` and every root file.
- After P0-001 merges, **P0-002, P0-003, P0-004 and P0-006 run in parallel**: their reservations are disjoint and none needs a dependency change.
- P0-005 starts after P0-004 merges (it edits `apps/web/src` subtrees). It can run alongside P0-007.
- P0-007 starts after P0-002, P0-003 and P0-004 merge and H2 is done. It is the only post-scaffold holder of `workspace-dependencies` (root `package.json` build script, possible root `requirements.txt` for the Python runtime).
- P0-009 runs after P0-002 and P0-003 merge; its three files overlap no other reservation, so it can run alongside P0-006 and P0-007.
- Any other ticket that discovers a dependency need stops and requests an approved `extend` for `workspace-dependencies` plus the manifest paths; this serializes it with P0-007.

## Human checkpoints

- **H1 — Contract agreement** (P0-001): a human non-author consumer reviewer agrees on `HealthResponse`, `Result`/error codes and the lemmatizer health behavior before schema coding. Reviewer: `nraboy` (confirmed by `extensa-io`, 2026-12-11). If `nraboy` authors P0-001, the coordinator assigns another non-author.
- **H2 — Atlas and Vercel setup** (blocks P0-007): owner `extensa-io`. Atlas M10 created (reported by `extensa-io`, 2026-12-11). Remaining: Vercel project linked to the repo, env vars for preview (`MONGODB_URI`, `MONGODB_DB`, `APP_ORIGIN`, `LEMMATIZER_URL`, `LEMMATIZER_TOKEN`, `LOG_LEVEL`), Atlas network access for Vercel functions, app database user.
- **H3 — Phase preview end to end**: on the `phase/0` preview, API health `ok`/`db: ok`, lemmatizer 200/401, shell loads with status ok, deep links fall back to the SPA, Chrome on Android offers install. Owner: `extensa-io`.
- **H4 — Post-release production check** (not a completion prerequisite): production deploy from `main` serves the same endpoints. Owner: `extensa-io`.

## Coverage

| Spec item | Ticket / checkpoint |
|---|---|
| Platform 1 workspace scaffold, `pnpm check` | P0-001 |
| Platform 2 contracts `result.ts`, `health.ts` | P0-001 |
| Platform 3 `apps/server` env, AppError, `buildApp`, health, logger, listen | P0-002 |
| Platform 4 `packages/db` client, indexes, migrate script | P0-002 |
| Platform 5 `api/index.ts` adapter | P0-007 |
| Platform 6 lemmatizer health, `api/lemmatize.py`; Python tooling and `py:setup` | P0-003; P0-001 |
| Platform 7 docker-compose, `db:up`/`db:down`, `.env.example` | P0-001 (token minimum: P0-009) |
| Platform 8 `vercel.json` | P0-007 |
| Platform 9 GitHub Actions | P0-006 |
| Platform 10 tests: env, health, error handler, redaction / lemmatizer | P0-002 / P0-003 |
| Experience 1 `apps/web` Vite/React/Router/Query, proxy, dist | P0-004 (manifest in P0-001) |
| Experience 2 design system, shadcn, theme toggle | P0-004 |
| Experience 3 layout shell, `APP_NAME` | P0-004 |
| Experience 4 typed API client | P0-005 |
| Experience 5 Home + API status card | P0-005 |
| Experience 6 not-found page | P0-004 |
| Experience 7 PWA | P0-004 |
| Experience 8 tests: status card, API client / layout, theme | P0-005 / P0-004 |
| AC `pnpm check` locally and in CI | P0-001, P0-006, all tickets |
| AC listed tests exist and pass | P0-002 … P0-005 |
| AC preview API + lemmatizer health | P0-007, H3 |
| AC preview shell, status ok, deep links, Android install | P0-007, H3 |
| AC WCAG AA contrast numbers | P0-004 (recorded), P0-008 (report) |
| AC phase report | P0-008 |
| AC review/merge evidence, preview verified end to end | all tickets, H3, P0-008 |
| AC `STATUS.md` complete only with evidence | P0-008 |
| Post-release production check | H4 |

## Review needs

- Human non-author review required (sensitive paths): P0-001 (manifests, lockfiles, `packages/db`, `packages/ai`, `apps/server`), P0-002 (`apps/server`, `packages/db`, migrate script), P0-003 (`api/lemmatize.py`), P0-006 (`.github`), P0-009 (`apps/server`, secrets), P0-007 (`api/`, `vercel.json`, `package.json`).
- Eligible for qualifying CodeRabbit approval if assessed low risk: P0-004, P0-005.
- P0-001 additionally needs H1 consumer agreement before schema coding.
- P0-008 metadata is excluded from CodeRabbit; it needs human review.

## Decisions and open questions

- **Dependency ownership:** P0-001 installs all Phase 0 npm and Python dependencies so four tickets can run concurrently after it merges. Later dependency changes need an approved `extend`.
- **Tests colocated** with sources (`*.test.ts`, Python under `services/lemmatizer/tests`), so implementation reservations cover their tests.
- **Repository owner and visibility:** resolved. `extensa-io` is a personal GitHub account; the product repo is public. The coordination tracker `extensa-io/language-learning-app-tracker` is private.
- **Preparation before kickoff:** moot. Phase 0 started 2026-12-11, after the December 10 kickoff (one day behind the published calendar).
- **Single Vercel project** serving SPA, Fastify adapter and Python function: open, resolved in P0-007 (fallback: two projects on one domain via rewrites, recorded in the report).
- **Node.js Active LTS and Python 3.12 on Vercel:** open, verified in P0-001 (versions) and P0-007 (runtime).
- **Checkpoint owners:** H1 reviewer `nraboy`; H2, H3 and H4 `extensa-io`.

## Phase report

`.specs/language-learning-app/reports/phase-0-foundations-and-app-shell.md` (P0-008).
