# AGENTS

This repository holds Parlot, a self-hostable language learning app built by a two-person team for the Evaluate & Learn hackathon 2026, and intended to keep running afterward as a real product. It teaches through spaced repetition and real content: beginners follow a generated curriculum, and intermediate and advanced learners study articles they bring in through RSS feeds, pasted links, or pasted text. AI generates exercises, grades free-text answers, and explains mistakes. The build is staged in phases, each split into two tracks worked concurrently by two people, with pull requests reviewed and merged sequentially as in a professional team.

## How to work in this repo

- Start every session by reading `.specs/INDEX.md` to find the active spec folder, then its `STATUS.md`, `design.md`, and the current phase spec.
- Work strictly phase by phase; the current phase spec is the single source of truth for scope. Do not implement later-phase work early, even partially, unless the current spec says so.
- Before starting a phase, verify everything listed in its `Depends on:` line exists and works. If it does not, stop and report.
- When a spec and this file conflict, the spec wins for scope and this file wins for conventions and invariants.
- Specs live in `.specs/`. Never quote or paraphrase them in commit messages, PR descriptions, code comments, or any public-facing text.
- Every phase ends with a phase report before the next begins. The report covers what was built, deviations from the spec and why, decisions made during the phase and their rationale, how each open question was resolved, dependency versions installed, and real numbers where they exist (test counts, latency, query timings, index sizes, token counts, cost). When the project is an article series, the report also includes an article capture section: the narrative of the phase, the teaching-moment code with a note on why it matters, and the numbers worth publishing.
- The check gate must pass before a phase is marked complete.
- `CLAUDE.md` contains exactly `@AGENTS.md` and nothing else; project-wide guidance lives only in this file.

## Conventions/

- New projects use TypeScript in strict mode everywhere, with a `tsconfig.json` and the TypeScript toolchain from the start; never default to plain JavaScript. In an existing codebase, follow its established language and toolchain. Where it already uses TypeScript, new code meets the strict bar even if older code does not, but do not change project-wide compiler settings unless the current phase spec says so.
- When a component justifiably uses another language (for example Python for ML training), state the exception, its boundary, and its reason in this file, and hold that language to an equivalent strictness bar.
- No `any`; no non-null assertions where a guard is reasonable.
- Zod at every external boundary (API input, env, model output); Zod schemas are the single type source, with TS types derived via `z.infer`.
- Named exports; no default exports except where the framework requires them.
- Expected failures (validation errors, not found, permission denied) return typed result objects. Exceptional failures throw an `AppError` carrying a user-safe message. Never leak internals to the client.
- Secrets only via environment variables validated by a Zod env schema at startup; never log secrets, tokens, or full message content.
- **MongoDB is the default database.** Use it for any new datastore unless a hard requirement makes it genuinely unsuitable, and state the reason in this file when you choose another. In an existing app, use the existing datastore unless the plan decided otherwise.
- Install current stable dependency versions and check live documentation rather than assuming API shapes. Commit the lockfile, and record the versions chosen in the phase report.

## Testing

- Every phase ships tests for the behavior it adds, and they run inside the check gate.
- Every non-negotiable invariant has at least one test that would fail if the invariant broke. Data isolation tests use at least two owners and assert that neither can reach the other's data.
- Every Zod boundary has tests for valid and invalid input.
- Data-layer tests run against a real MongoDB instance (local or ephemeral), not a mock.
- The check gate runs, at minimum: typecheck, lint, format check, and the test suite. In an existing app, extend its existing gate rather than replacing it.

## Git and collaboration

- Never add Claude or AI references to commit messages.
- Never push to git without being explicitly asked. At the end of a phase, prepare the release (check gate green, report written, status updated) and stop; the user triggers the push to `main` and the deploy.

## Team workflow

Two people build concurrently, each running their own agent sessions. These rules apply on top of Git and collaboration above.

- **Tracks.** Every phase `<n>` has two spec files: `phase-<n>a-*` (Track A, platform: server, data, engine, AI, lemmatizer) and `phase-<n>b-*` (Track B, experience: web app, gamification UI, admin UI). An agent session works on exactly one track spec at a time.
- **Path ownership.** Track A owns `apps/server/`, `api/`, `packages/db/`, `packages/engine/`, `packages/ai/`, `packages/contracts/`, `services/`, `scripts/`, and root tooling config (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, lint and format config, `vercel.json`, CI). Track B owns `apps/web/`. A track that needs a change in the other track's paths stops and reports it; it does not make the change.
- **Branches.** At the start of phase `<n>`, the user creates `phase/<n>` from `main`. Track work happens on branches named `phase/<n>a-<topic>` or `phase/<n>b-<topic>`, created from `phase/<n>`. Pull requests target `phase/<n>`, are reviewed by the other team member, and are merged one at a time. After each merge, any other open track branch rebases onto `phase/<n>` and re-runs the check gate.
- **Merge order within a phase.** First, the Track A contracts pull request (the `packages/contracts` additions for the phase). Second, the remaining Track A pull requests. Third, the Track B pull requests. Track B may start as soon as the contracts pull request is merged, building against the contract schemas with MSW handlers, but its final pull request must be verified against the real API running locally before review.
- **Release.** A phase is releasable when both of its track specs are `complete` in `STATUS.md` and the check gate passes on `phase/<n>`. Before release, the phase branch's Vercel preview deployment is verified end to end by a person. The user merges `phase/<n>` into `main`, which triggers the production deploy, then runs `pnpm db:migrate` against production if the phase added indexes. Agents never push, open pull requests, or merge.
- **Status and reports.** Each agent updates only its own track's rows in `STATUS.md` and writes one report per track spec.

## Stack

- **Language and tooling:** TypeScript (strict) on Node.js current Active LTS, pnpm workspaces, ESLint with `typescript-eslint` strict type-checked rules, Prettier, Vitest.
- **Web app:** Vite, React, React Router, TanStack Query, Tailwind CSS, shadcn/ui on Radix primitives, lucide-react, react-hook-form with the Zod resolver, `vite-plugin-pwa`, fonts Inter and Literata self-hosted via Fontsource. Component tests use Testing Library and MSW.
- **API:** Fastify, served locally with `listen` and on Vercel through a thin function adapter in `api/index.ts`. `@fastify/cookie`, `@fastify/rate-limit`, `jose` for session tokens, `@node-rs/argon2` for password hashing, `rss-parser`, `@mozilla/readability` with `linkedom` for article extraction.
- **Data:** MongoDB Atlas (M0 to start, AWS us-east-1) through the official `mongodb` Node.js driver, `mongodb-client-encryption` for explicit client-side field level encryption, Atlas Vector Search. Local development and tests use the `mongodb/mongodb-atlas-local` Docker image, which supports search and vector search.
- **Learning engine:** `ts-fsrs` for spaced-repetition scheduling.
- **AI:** Vercel AI SDK with the Amazon Bedrock provider (shared app key) and the OpenAI and Anthropic providers (bring-your-own-key). Voyage AI embeddings over its HTTP API.
- **Lemmatizer:** Python 3.12, spaCy with the small trained pipelines for French, Spanish, Italian, and Portuguese, FastAPI, pydantic, managed with uv. The lexicon build script also uses `wordfreq`.
- **Hosting:** Vercel Pro, region `iad1`, Vercel Cron. CI on GitHub Actions running the check gate.

## Repo layout

```
api/                     Vercel function entrypoints only (thin adapters)
  index.ts               Fastify adapter for all /api routes except the lemmatizer
  lemmatize.py           Imports the lemmatizer app from services/lemmatizer
apps/
  server/                Fastify app factory, routes, plugins, server-only libs
  web/                   React PWA
packages/
  contracts/             Zod API schemas, shared by server and web; result types
  db/                    Mongo client, document schemas, repositories, index definitions
  engine/                Pure logic: FSRS wrapper, frontier, scoring, gamification
  ai/                    Model gateway, providers, model config, pricing, prompts, validators
services/
  lemmatizer/            Python lemmatizer package and its tests
scripts/                 Seed, migrate, and lexicon build/import scripts
data/lexicon/            Generated lexicon files (gitignored)
docker-compose.yml       Local atlas-local instance
vercel.json              Rewrites, functions, region, crons
```

## Data model

MongoDB, database name from `MONGODB_DB`. Document schemas live in `packages/db/src/schemas/` as Zod schemas, one file per collection; API request and response schemas live in `packages/contracts/src/`. Index definitions live in `packages/db/src/indexes.ts` and are applied by `pnpm db:migrate`, never at request time.

User-owned collections (every document carries `userId`): `apiKeys`, `enrollments`, `learnerItems`, `feeds`, `articles`, `exercises`, `lessonProgress`, and the time-series collections `reviews` and `usage` (with `userId` in the meta field). Account collections: `users`, `invites`. Shared collections (no `userId`, no personal data): `languages`, `lexemes`, `articleAnalyses`, `curricula`, `grammarPoints`, `lessons`. Encryption key vault: `encryption.__keyVault`. Field-level detail is in `design.md`.

## Non-negotiable invariants

1. **Data isolation.** Every query touching user-owned data filters by `userId` at the repository layer, taking the id from the verified session, never from request input. No route or search returns another user's data. Vector search on articles applies `userId` and `language` as a pre-filter inside `$vectorSearch`, never as a later `$match`.
2. **Server-side authorization.** Role (`admin` or `learner`) is resolved server-side and carried in the session token, together with the user's `tokenVersion`. The client never supplies its own role. Admin routes check the role on the server for every request.
3. **Secrets discipline.** Secrets reach the app only through environment variables validated by a Zod env schema at startup. Never log secrets, tokens, API keys, passwords, or full user content (article text, answers) in production paths.
4. **Boundary validation.** Every external input (request bodies, query params, RSS and HTML content, lemmatizer responses, model responses, embedding responses) is parsed with Zod before use.
5. **Admins see accounts and usage, never learning content.** Admin endpoints expose user accounts and usage metadata only. No admin route returns another user's articles, answers, exercises, or review history.
6. **Single path to models.** The model gateway in `packages/ai` is the only code that calls a model or embedding API. Every call records a usage event. The shared Bedrock key is used only when the user has no key of their own for the task, `sharedKey.enabled` is true, and the month's spend is under budget, all checked server-side before the call.
7. **User API keys stay encrypted.** Bring-your-own keys are encrypted with explicit client-side field level encryption before they are written. Plaintext exists only in memory during a gateway call. The API returns only the provider and the last four characters.
8. **Shared collections hold no personal data.** Documents in shared collections never contain `userId` or user-identifying data. An `articleAnalyses` document is reachable only through an article owned by the requester.
9. **Validated content only.** Generated learner-facing content (exercises, glosses, lessons, curricula) is shown or stored as usable only after it passes its Zod schema, its deterministic checks, and the language variant check.
10. **Immediate revocation.** Disabling a user or changing their role increments `tokenVersion`; every authenticated request compares the token's version with the stored one.
11. **Safe server-side fetching.** Every fetch of a user-supplied URL (links and feeds) goes through the SSRF guard: http and https only, every resolved address (including after redirects) must be public, with size and time limits.
12. **Internal endpoints require secrets.** The lemmatizer rejects requests without `LEMMATIZER_TOKEN`; cron routes reject requests without `CRON_SECRET`.
13. **Deterministic scheduling.** Review scheduling is computed only by the FSRS engine. No model output sets due dates or ratings directly; model grading verdicts map to ratings through the fixed table in `packages/engine`.

## Convention exceptions

- **Python lemmatizer and lexicon build.** `services/lemmatizer/` and `scripts/lexicon/` are Python because spaCy and wordfreq have no TypeScript equivalents of comparable quality. The boundary is the HTTP endpoint `POST /api/lemmatize` and the lexicon JSON files in `data/lexicon/`, both validated with Zod on the TypeScript side. The equivalent strictness bar: `mypy --strict`, Ruff for lint and format, pydantic models at every boundary, no `Any`, and pytest tests inside the check gate.
- **Default exports.** Allowed only where a framework requires them: Vercel function entrypoints in `api/` and tool config files (Vite, Tailwind, ESLint, Vitest).

## Environment variables

Validated at startup by the env schema in `apps/server/src/env.ts` (and `services/lemmatizer` for its own variables). Names and purpose only; `.env.example` lists them.

| Name | Purpose |
|---|---|
| `MONGODB_URI` | Connection string for the app database |
| `MONGODB_DB` | Database name |
| `MONGODB_URI_TEST` | Connection string used by tests (local atlas-local) |
| `APP_ORIGIN` | Public origin of the app, used for cookies, Origin checks, and invite links |
| `SESSION_SECRET` | Signing key for session tokens |
| `CSFLE_LOCAL_MASTER_KEY` | Base64 96-byte local master key for client-side field level encryption |
| `BEDROCK_API_KEY` | Shared app key for Amazon Bedrock |
| `BEDROCK_REGION` | AWS region for Bedrock calls |
| `VOYAGE_API_KEY` | App key for Voyage AI embeddings |
| `LEMMATIZER_URL` | Base URL of the lemmatizer endpoint |
| `LEMMATIZER_TOKEN` | Shared secret between the API and the lemmatizer |
| `CRON_SECRET` | Secret Vercel Cron sends to cron routes |
| `BOOTSTRAP_ADMIN_EMAIL` | Email for the first admin, used by the seed script |
| `LOG_LEVEL` | Log verbosity |

## Commands

- `pnpm install` and `pnpm py:setup` (creates the Python environment with uv and installs the spaCy pipelines).
- `pnpm db:up` and `pnpm db:down`: start or stop the local atlas-local container.
- `pnpm dev`: runs the web app, the API with `listen`, and the lemmatizer with uvicorn, all locally.
- `pnpm check`: the check gate. Runs TypeScript typecheck across the workspace, ESLint, Prettier check, Vitest (with `db:up` required), and the Python checks (Ruff lint, Ruff format check, mypy strict, pytest).
- `pnpm test`: Vitest and pytest only.
- `pnpm db:migrate`: applies index and search index definitions to the database in `MONGODB_URI`.
- `pnpm seed:admin`: creates the bootstrap admin invite and prints its link.
- `pnpm seed:languages`, `pnpm lexicon:build`, `pnpm lexicon:import`: language registry and lexicon data.
- `pnpm seed:demo`: demo learners and content (added in Phase 6a).
