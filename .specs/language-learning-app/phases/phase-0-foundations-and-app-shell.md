# Phase 0 Foundations and app shell

Goal: A deployable workspace with the check gate, CI, Atlas connection, health endpoints for the API and the lemmatizer, and a working Vercel pipeline for previews and production. An installable PWA shell with the design system, responsive layout, theme switching, and a live API health view, deployed alongside the API.

Depends on: none

Ticket branches: `phase/0-<ticket-id>-<topic>` from `phase/0` (lowercase ticket ID, for example `phase/0-p0-001-contracts`).

## Ticket execution

Three developers share one approved backlog under `tickets/phase-0/`, with IDs such as `P0-001`. Any confirmed developer may claim an eligible ticket; one session implements one claimed ticket after separate build-plan approval. Follow AGENTS.md for the authoritative ledger, atomic ticket/resource claims, allowed paths, shared-file coordination, agent pushes/PR creation, human review/merge, and coordinator-owned phase closeout. There are no architectural ownership tracks or blanket platform-before-experience merge rules.

Map every scope item and acceptance criterion below to a ticket or named human checkpoint. Reserve overlapping paths and named shared resources atomically, including `workspace-dependencies` for manifest/lockfile changes. Required dependencies merge first; independent tickets may proceed concurrently. API consumers use schema-validated MSW fixtures but require the real local API before final review. Ticket progress never substitutes for phase completion. Automatic concurrent claiming stays disabled until the approved coordination tooling and private shared ledger are operational.

## Required handoffs

The first ticket combines the workspace scaffold and reviewed health/result contracts, boundary tests, validated fixtures, and endpoint behavior reference. A human non-author consumer reviewer agrees on behavior before schema coding. Dependent API/UI implementation waits for that PR merge.

App-shell tickets depend on the workspace scaffold and health/result contract PR merged into `phase/0` (pnpm workspace, `tsconfig.base.json`, lint and format config, check gate, `packages/contracts` with `HealthResponse`). Pin the merged baseline in dependent tickets. Request contract amendments through a separate reviewed ticket rather than changing schemas silently in implementation.

## In scope

### Platform capabilities

1. Workspace scaffold, delivered as the first pull request so dependent implementation can start:
   - `pnpm-workspace.yaml` with `apps/*`, `packages/*`; root `package.json` scripts listed in AGENTS.md Commands (later-phase scripts are added in their phases).
   - `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, project references per package.
   - ESLint flat config with `typescript-eslint` strict type-checked rules, a rule banning default exports outside the allowed paths, Prettier config.
   - Empty packages with `src/index.ts` and Vitest config: `packages/contracts`, `packages/db`, `packages/engine`, `packages/ai`; `apps/server`.
   - `pnpm check` wired to typecheck, lint, format check, Vitest, and the Python checks.
2. `packages/contracts`: `result.ts` (Result type and error code enum from design.md), `health.ts` (`HealthResponse`: `status`, `version`, `db` as `ok` or `down`).
3. `apps/server`:
   - `env.ts`: Zod env schema for the variables used in this phase (`MONGODB_URI`, `MONGODB_DB`, `APP_ORIGIN`, `LEMMATIZER_URL`, `LEMMATIZER_TOKEN`, `LOG_LEVEL`), failing fast with a redacted message.
   - `AppError` and the error-to-HTTP mapping; a Fastify error handler that returns only user-safe messages.
   - `buildApp(deps)` factory; `GET /api/health` pinging the database with a 1 second timeout.
   - Logger with redaction paths for `authorization`, `cookie`, `password`, `key`, `token`, `text`.
   - Local entry that calls `listen` on port 3001.
4. `packages/db`: `getClient()` cached at module scope with `maxPoolSize` 10; `indexes.ts` with an empty registry; `scripts/db-migrate.ts` applying the registry.
5. `api/index.ts`: Vercel Node function adapter that builds the app once per instance and forwards requests.
6. `services/lemmatizer`:
   - uv project, Python 3.12, FastAPI app with `GET /api/lemmatize/health` returning `{ "status": "ok" }` when the `Authorization: Bearer <LEMMATIZER_TOKEN>` header matches, 401 otherwise; pydantic settings for its env.
   - `api/lemmatize.py` exposing the app to Vercel.
   - Ruff, mypy strict, and pytest configured; `pnpm py:setup` and the Python part of `pnpm check`.
7. `docker-compose.yml` with `mongodb/mongodb-atlas-local`; `pnpm db:up` and `pnpm db:down`; `.env.example`.
8. `vercel.json`: region `iad1`; rewrites (`/api/lemmatize/*` to the Python function, other `/api/*` to `api/index.ts`, everything else to the SPA `index.html`); build command producing `apps/web/dist` as the output directory once the app-shell ticket adds it.
9. GitHub Actions workflow on pull requests and pushes: Node LTS, pnpm, Python 3.12 with uv, an atlas-local service container, `pnpm check`.
10. Tests:
    - Env schema: valid input parses; each missing or malformed variable fails with a message that contains no values.
    - Health route against the real test database returns `db: ok`; with an unreachable URI returns `db: down` without leaking connection details.
    - Error handler: an `AppError` with an internal cause serializes only its safe message.
    - Logger redaction: a log line containing a cookie and a token header shows them redacted.
    - Lemmatizer health: 200 with the token, 401 without and with a wrong token (pytest).

### Experience capabilities

1. `apps/web` with Vite, React, TypeScript strict, React Router, TanStack Query; dev server proxy for `/api` to port 3001; build output `apps/web/dist`.
2. Design system per design.md Visual identity:
   - Tailwind CSS with `tokens.css` defining light and dark color variables, mapped into the Tailwind theme.
   - Inter and Literata via Fontsource, with the type scale from design.md.
   - shadcn/ui initialized into `src/components/ui/` with: button, card, input, textarea, label, dialog, popover, toast, tabs, badge, progress, switch, dropdown menu, table, skeleton.
   - Theme toggle (system, light, dark) persisted in `localStorage`, applied before first paint.
3. Layout shell per design.md Components and responsive strategy: bottom tab bar below `lg`, left sidebar from `lg`, content container, `APP_NAME` constant. Navigation shows only Home in this phase.
4. Typed API client `src/lib/api.ts`: fetch wrapper with credentials, JSON only, parsing every response with its contracts schema and returning a `Result`.
5. Home page showing the app name and an API status card fed by `GET /api/health` (states: loading, ok, database down, unreachable, invalid response).
6. Not-found page.
7. PWA: `vite-plugin-pwa` manifest (name, short name, theme color, generic icon set in 192 and 512 px plus maskable; no mascot), service worker caching the app shell only.
8. Tests (Vitest, Testing Library, MSW):
   - Status card renders each state, including a response that fails schema validation.
   - Layout renders the bottom tab bar below `lg` (checked at phone and tablet widths) and the sidebar from `lg` (matchMedia stub).
   - Theme toggle switches and persists.
   - API client returns the client-only `invalid_response` for a malformed success payload; `validation_error` is reserved for a server 400 or 422.

## Out of scope

- Auth, users, or any collection.
- Real lemmatization (Phase 2).
- Any route other than Home and not-found; login and auth screens (Phase 1).

## Acceptance criteria

- `pnpm check` passes locally and in CI.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/0`, `GET /api/health` returns `status: ok` and `db: ok` against Atlas, and the lemmatizer health endpoint returns 200 with the token and 401 without.
- On the Vercel preview of `phase/0`, the shell loads, the status card shows ok, deep links fall back to the SPA, and Chrome on Android offers installation.
- Both themes meet WCAG AA contrast for body text and buttons (verified with a contrast checker; numbers recorded in the report).
- The phase report is written to `.specs/language-learning-app/reports/phase-0-foundations-and-app-shell.md` (contents defined in AGENTS.md).
- All required tickets have verified human non-author review and merge evidence, and a person verifies the complete phase preview end to end.
- `STATUS.md` marks the phase `complete` only after the required evidence is recorded.

## Post-release human verification

These retained production checks happen after the human release and are not prerequisites for marking the phase complete. Verify equivalent behavior on the phase preview before release, record production follow-up ownership, and capture actual post-release evidence separately.

- A production deploy from `main` serves the same endpoints after release.

## Open questions

- Confirm that Vercel serves the static SPA, the Fastify adapter, and the Python function from one project with the planned `vercel.json`. If it cannot, fall back to two Vercel projects (web and API) on one domain through rewrites, and record the change.
- Confirm the current Node.js Active LTS and Python 3.12 runtime support on Vercel.
- GitHub repository owner and visibility (a personal account, per the hackathon rules) and who creates the Atlas project and the Vercel project; the user supplies the secrets.
- Whether preparation before the December 10 kickoff is allowed by the hackathon organizers.
