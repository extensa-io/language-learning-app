# Phase 1 ticket graph

- Phase spec: `.specs/language-learning-app/phases/phase-1-accounts-and-ai-access.md` (revision 2, hackathon scope) · Integration branch: `phase/1` from `pending`
- Approved by: `extensa-io` · Approval evidence: graph and scope cuts approved in the extensa-io planning session, 2026-12-14 UTC · Revision: 4 (revision 2: Bedrock IAM credentials, approved by `extensa-io` in the P1-003 build session, 2026-12-14 UTC; revision 3: P1-007 owner reconciliation and P1-008 Vercel encryption module, approved by `extensa-io` on 2026-12-15 UTC; revision 4: P1-009 Bedrock `ping` model, approved by `extensa-io` on 2026-12-15 UTC)
- Ticket definitions: `.specs/language-learning-app/tickets/phase-1/`. Mutable claims, owners, lifecycle, blockers, branches and PR references live only in the coordination ledger.
- Staffing: web tickets use the `P1-2xx` range and are taken by `nraboy` by team agreement (a staffing choice, not path ownership; any confirmed developer may still claim them). Backend tickets use `P1-0xx`.

| ID | Kind | Pri | Depends on | Scope | Reserved paths/resources |
|---|---|---|---|---|---|
| **P1-001** Contracts + Phase 1 dependencies | contract | 1 | — | `auth.ts`, `admin.ts`, `apiKeys.ts`, `ai.ts` with valid/invalid tests, validated fixtures, endpoint behavior reference. Installs **every Phase 1 npm dependency**. | `packages/contracts/src`, `packages/contracts/README.md`, all workspace `package.json` files, `pnpm-lock.yaml`, **`workspace-dependencies`** |
| **P1-002** Auth and users | implementation | 2 | P1-001 | `users` schema/index/repository, argon2id, `jose` session plugin with `tokenVersion`, `requireRole`, Origin check, login rate limit, login/logout, `GET`/`PATCH /api/me` (with an injected AI-source resolver returning `none` until P1-004), empty registered admin plugin, `seed:admin`, env `SESSION_SECRET`/`BOOTSTRAP_ADMIN_EMAIL`. | `apps/server/src/auth`, `apps/server/src/me`, `apps/server/src/admin`, server `app.ts`/`main.ts`/`env.ts`/`env.test.ts`/`errors.ts`/`errors.test.ts`/`test-support.ts`, `api/index.ts`, `packages/db/src/schemas/users.ts`, `packages/db/src/repositories/users.ts`(+test), `packages/db/src/indexes.ts`(+test), `packages/db/src/index.ts`, `scripts/seed-admin.ts`, `package.json`, `.env.example`, **`workspace-dependencies`** |
| **P1-003** Gateway core | implementation | 2 | P1-001 | `packages/ai`: `createGateway`, Bedrock/OpenAI/Anthropic adapters, `models.ts`, key-resolution function, `ping` task, typed results (`needs_api_key`, `provider_error`). No routes, no database, no env. | `packages/ai/src`, `packages/ai/tsconfig.json`, `packages/ai/vitest.config.ts` |
| **P1-004** Keys and AI routes | implementation | 3 | P1-002, P1-003 | `apiKeys` schema/index/repository, explicit encryption (key vault, `byok` data key in migrate), `/api/me/api-keys` routes, real AI-source resolver on `/api/me`, `POST /api/me/ai/test`, env `CSFLE_LOCAL_MASTER_KEY`/`AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`/`AWS_REGION`. | `apps/server/src/me`, server `app.ts`/`main.ts`/`env.ts`/`env.test.ts`/`test-support.ts`, `api/index.ts`, `packages/db/src/schemas/apiKeys.ts`, `packages/db/src/repositories/apiKeys.ts`(+test), `packages/db/src/encryption.ts`(+test), `packages/db/src/indexes.ts`(+test), `packages/db/src/migrate.ts`(+test), `packages/db/src/index.ts`, `.env.example` |
| **P1-005** Admin API | implementation | 3 | P1-002 | `GET`/`POST /api/admin/users`, `PATCH /api/admin/users/:id` (status, role, sharedKeyEnabled; `tokenVersion` bump; no self-disable/demote). | `apps/server/src/admin`, `packages/db/src/repositories/users.ts`(+test) |
| **P1-201** Session, login, guards | implementation | 2 | P1-001 (final real-API review needs P1-002) | `useMe`, unauthenticated handler, auth and admin guards, `/login`, sign-out, mock auth handlers/fixtures and sign-in shortcut (frontend specs 04 Phase 1 part, 05). | `apps/web/src/features/auth`, `apps/web/src/lib`, `apps/web/src/mocks`, `apps/web/src/routes`, `apps/web/src/layout`, `apps/web/src/test`, `apps/web/src/app.tsx` |
| **P1-202** Settings | implementation | 3 | P1-201 (final real-API review needs P1-004) | `/settings` profile (display name) and AI access (source banner, key add/replace/delete, Test AI access) (frontend spec 09). | `apps/web/src/features/settings`, `apps/web/src/mocks`, `apps/web/src/routes`, `apps/web/src/layout/navigation.ts`, `apps/web/src/test` |
| **P1-203** Admin users page | implementation | 3 | P1-201 (final real-API review needs P1-005) | `/admin/users` table, create-user dialog, enable/disable, role, shared-key switch (frontend spec 23). | `apps/web/src/features/admin`, `apps/web/src/mocks`, `apps/web/src/routes`, `apps/web/src/layout/navigation.ts`, `apps/web/src/test` |
| **P1-007** Owner reconciliation of merged PRs | coordination | 2 | — | `reconcile-external` accepts the ticket's claim owner (all Git checks kept); tool 1.2.0 accepting 1.1.0 ledgers; tests on a real temporary Git repo; README; skill 2.8.0 with direct owner reconciliation. Not a closeout prerequisite. | `scripts/coordination/src/engine.ts`, `scripts/coordination/src/schema.ts`, `scripts/coordination/tests/coordination.test.ts`, `scripts/coordination/README.md`, `scripts/coordination/package.json` (version only), `.assets/phase-build/SKILL.md` |
| **P1-008** Load the encryption module in the Vercel function | implementation | 1 | P1-004 | Static side-effect import of `mongodb-client-encryption` in `api/index.ts` so Vercel's file tracing ships it (the driver's optional `require` is not traced); verify on a `vercel deploy` preview of the ticket branch. | `api/index.ts` |
| **P1-009** Shared AI test model on Bedrock | implementation | 1 | P1-003 | Bedrock `ping` model `us.amazon.nova-micro-v1:0` (no Marketplace subscription for Claude Haiku 5.5); no Anthropic-only `output_config` sent to Bedrock. | `packages/ai/src/models.ts`, `packages/ai/src/prompts/ping.ts`, `packages/ai/src/gateway.test.ts` |
| **P1-006** Phase closeout | closeout | 9 | P1-001 … P1-005, P1-008, P1-201 … P1-203, H2, H3 | Short phase report, `STATUS.md` phase row, link to this graph. | `.specs/language-learning-app/reports/phase-1-accounts-and-ai-access.md`, `.specs/language-learning-app/STATUS.md`, this document (coordinator `extensa-io`) |

## Concurrency

- P1-001 runs alone; it holds `workspace-dependencies` and every manifest.
- After P1-001 merges, **P1-002, P1-003 and P1-201 run in parallel** (disjoint reservations: server/db, `packages/ai`, `apps/web`).
- After P1-002 merges, **P1-005** starts. After P1-002 and P1-003 merge, **P1-004** starts. P1-004 and P1-005 run in parallel: P1-005 touches only `apps/server/src/admin` (pre-registered by P1-002) and the users repository; P1-004 never touches either.
- P1-202 and P1-203 both reserve `apps/web/src/mocks`, `routes`, `layout/navigation.ts` and `test`, so they run one after the other (same developer, so no real loss). Both can build on MSW before their backend ticket merges; final review needs the real local API.
- P1-008 reserves only `api/index.ts`, which no open ticket reserves, so it runs alongside P1-005, P1-202, P1-203 and P1-007.
- P1-007 touches only coordination tooling and the shared skill, so it runs in parallel with every product ticket.
- P1-002 is the only post-contract holder of `workspace-dependencies` (the `seed:admin` script line in root `package.json`). Any other dependency need stops and requests an approved `extend`.

## Human checkpoints

- **H1 — Contract agreement** (P1-001): `nraboy` (web consumer) agrees on the contract in the P1-001 PR review. If `nraboy` authors P1-001, the coordinator names another non-author.
- **H2 — Environment and data setup** (blocks preview verification), owner `extensa-io`: Vercel preview env vars `SESSION_SECRET`, `CSFLE_LOCAL_MASTER_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `BOOTSTRAP_ADMIN_EMAIL`; an IAM user with `bedrock:InvokeModel`; Bedrock model access in the chosen region; `pnpm db:migrate` and `pnpm seed:admin` against the shared preview/production database (preview and production share one database, so these are production operations and stay human-owned).
- **H3 — Phase preview end to end**, owner `extensa-io`: on the `phase/1` preview, the seeded admin logs in, creates a learner, enables the shared key, and the learner's AI test succeeds through Bedrock; a second learner adds an OpenAI key and the AI test succeeds through BYOK; all through the UI on desktop and Android.
- **H4 — Post-release production check** (not a completion prerequisite), owner `extensa-io`.

## Coverage

| Spec item | Ticket / checkpoint |
|---|---|
| Platform 1 contracts | P1-001 |
| Platform 2 `users`; `apiKeys`, key vault | P1-002; P1-004 |
| Platform 3 auth, sessions, `requireRole`, Origin, rate limit, argon2id | P1-002 |
| Platform 4 `seed:admin` | P1-002; run on preview in H2 |
| Platform 5 admin API | P1-005 |
| Platform 6 BYOK keys and encryption | P1-004 |
| Platform 7 gateway, adapters, key resolution, `ping` | P1-003 |
| Platform 8 `POST /api/me/ai/test`, `ai` on `/api/me` | P1-004 |
| Platform 9 env additions | P1-002 (session, bootstrap), P1-004 (CSFLE, Bedrock) |
| Platform 10 tests: login, rate limit, seed, revocation, 403, forged token, role injection, Origin / admin create, self-protection / isolation, encryption / key resolution, invalid output / boundary | P1-002 / P1-005 / P1-004 / P1-003 / P1-001 |
| Experience 1 session handling and guards | P1-201 |
| Experience 2 `/login`, logout | P1-201 |
| Experience 3 `/settings` | P1-202 |
| Experience 4 `/admin/users` | P1-203 |
| Experience 5 navigation (Settings; Admin for admins) | P1-202, P1-203 |
| Experience 6 MSW tests | P1-201, P1-202, P1-203 |
| AC `pnpm check` | every ticket; P1-006 on `phase/1` |
| AC tests exist and pass | P1-001 … P1-005, P1-201 … P1-203 |
| AC preview API flow; UI flow on desktop and Android | H2, H3 |
| AC phase report; `STATUS.md` | P1-006 |
| AC review/merge evidence; preview verified | all tickets, H3, P1-006 |

## Review needs

- Human non-author review required (sensitive paths): P1-001 (manifests, lockfile), P1-002 (`apps/server`, `packages/db`, `api/`, auth, `package.json`), P1-003 (`packages/ai`), P1-004 (`apps/server`, `packages/db`, `api/`, encryption), P1-005 (`apps/server`, `packages/db`), P1-201 (`apps/web/src/features/auth`), P1-007 (coordination tooling, review/merge policy), P1-008 (`api/`, deployment).
- Eligible for qualifying CodeRabbit approval: P1-202, P1-203 (name CodeRabbit as the reviewer at handoff).
- P1-006 metadata is excluded from CodeRabbit; it needs human review.

## Decisions and open questions

- **Scope cuts (spec revision 2):** no invites, usage metering, budgets, admin usage report, or user timezones. Admins create users with a password; `seed:admin` creates the first admin. The shared Bedrock key is gated only by `sharedKeyEnabled`, with no spend limit. The existing `budget_exceeded` error code stays in the Phase 0 contract enum but is unused.
- **Contract agreement** happens in the P1-001 PR review (AGENTS.md contract-first gate, as revised).
- **Dependency ownership:** P1-001 installs all Phase 1 npm dependencies so P1-002, P1-003 and P1-201 can run concurrently. P1-002 adds only the `seed:admin` script line.
- **`/api/me` AI source:** P1-002 ships `GET /api/me` with an injected resolver that returns `none`; P1-004 replaces it with the real resolver. This keeps P1-002 independent of the gateway.
- **Admin plugin pre-registration:** P1-002 registers an empty admin route plugin under `apps/server/src/admin` so P1-005 never edits `app.ts` and runs in parallel with P1-004.
- **Users repository export:** P1-002 exports the users repository module from `packages/db/src/index.ts` wholesale, so P1-005 adds functions without editing the index.
- **Placeholder schemas** in frontend specs mean "contract schemas from `packages/contracts`" (frontend README).
- **Bedrock credentials (resolved in P1-003, revision 2):** the shared Bedrock account uses IAM access keys (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION=us-east-1`), by developer choice, although the provider also supports a Bedrock API key. `ping` models are recorded in P1-003.
- **`mongodb-client-encryption` on Vercel (P1-004):** the bundle keeps it external and resolves it from the root `node_modules`, so it is a root dependency; the `phase/1` preview then failed with `MODULE_NOT_FOUND` because Vercel's file tracing does not follow the driver's optional `require`; P1-008 adds a static import so the module ships with the function.
- **Owner reconciliation (revision 3):** a PR merged without a recorded ready-for-review handoff could only be reconciled by the coordinator. P1-007 lets the claim owner do it with the same Git checks. It is coordination tooling, not phase scope, so P1-006 does not depend on it.
- **Checkpoint owners:** H1 `nraboy`; H2, H3, H4 and closeout `extensa-io`.

## Phase report

`.specs/language-learning-app/reports/phase-1-accounts-and-ai-access.md` (P1-006).
