# Phase 0a Platform foundations

Goal: A deployable workspace with the check gate, CI, Atlas connection, health endpoints for the API and the lemmatizer, and a working Vercel pipeline for previews and production.

Depends on: none

Track: A (platform). Ticket branches `phase/0a-<ticket-id>-<topic>` from `phase/0`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-0/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. The first ticket combines the workspace scaffold and reviewed health/result contracts, boundary tests, validated fixtures, and endpoint behavior reference. API/UI implementation waits for that PR merge. Separate platform tickets may then run concurrently within non-overlapping owned paths. Map all acceptance criteria to tickets or named human checkpoints; partial ticket completion never completes this track.

## In scope

1. Workspace scaffold, delivered as the first pull request so Track B can start:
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
8. `vercel.json`: region `iad1`; rewrites (`/api/lemmatize/*` to the Python function, other `/api/*` to `api/index.ts`, everything else to the SPA `index.html`); build command producing `apps/web/dist` as the output directory once Track B adds it.
9. GitHub Actions workflow on pull requests and pushes: Node LTS, pnpm, Python 3.12 with uv, an atlas-local service container, `pnpm check`.
10. Tests:
    - Env schema: valid input parses; each missing or malformed variable fails with a message that contains no values.
    - Health route against the real test database returns `db: ok`; with an unreachable URI returns `db: down` without leaking connection details.
    - Error handler: an `AppError` with an internal cause serializes only its safe message.
    - Logger redaction: a log line containing a cookie and a token header shows them redacted.
    - Lemmatizer health: 200 with the token, 401 without and with a wrong token (pytest).

## Out of scope

- Anything under `apps/web/` (Phase 0b).
- Auth, users, or any collection.
- Real lemmatization (Phase 2a).

## Acceptance criteria

- `pnpm check` passes locally and in CI.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/0`, `GET /api/health` returns `status: ok` and `db: ok` against Atlas, and the lemmatizer health endpoint returns 200 with the token and 401 without.
- A production deploy from `main` serves the same endpoints after release.
- The phase report is written to `.specs/language-learning-app/reports/phase-0a-platform-foundations.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.

## Open questions

- Confirm that Vercel serves the static SPA, the Fastify adapter, and the Python function from one project with the planned `vercel.json`. If it cannot, fall back to two Vercel projects (web and API) on one domain through rewrites, and record the change.
- Confirm the current Node.js Active LTS and Python 3.12 runtime support on Vercel.
- GitHub repository owner and visibility (a personal account, per the hackathon rules) and who creates the Atlas project and the Vercel project; the user supplies the secrets.
- Whether preparation before the December 10 kickoff is allowed by the hackathon organizers.
