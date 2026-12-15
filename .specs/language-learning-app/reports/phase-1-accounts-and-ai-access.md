# Phase 1 report — Accounts and AI access

- Phase spec: `.specs/language-learning-app/phases/phase-1-accounts-and-ai-access.md` (revision 2, hackathon scope)
- Ticket graph: `.specs/language-learning-app/phases/phase-1-accounts-and-ai-access-tickets.md` (revision 4)
- Integration branch: `phase/1` at `7489540` (PR #46 merge), 2026-12-15; created from `main` at `bb85a9e`
- Coordinator: `extensa-io` (closeout ticket P1-006)
- Status: complete. H3 verified and review exceptions accepted by `extensa-io` on 2026-12-15.

## What was built

| Ticket | Scope | PR | Merge |
|---|---|---|---|
| P1-001 | Contracts: `auth.ts`, `admin.ts`, `apiKeys.ts`, `ai.ts` with valid/invalid tests, schema-validated MSW fixtures, endpoint behavior reference; all Phase 1 npm dependencies | #34 | `eaa6fbf` |
| P1-002 | `users` collection and repository, argon2id passwords, `jose` session cookie with `tokenVersion` revocation, `requireRole`, Origin check, login rate limit, login/logout, `GET`/`PATCH /api/me`, `seed:admin` | #35 | `9fb5e4b` |
| P1-003 | Model gateway in `packages/ai`: `createGateway` with `ping`, OpenAI/Anthropic/Bedrock adapters through the AI SDK, key resolution (own OpenAI, own Anthropic, shared Bedrock, `needs_api_key`), typed `provider_error` without provider text or keys | #36 | `e2fc0f1` |
| P1-004 | Encrypted bring-your-own keys (explicit client-side field level encryption, local master key, `byok` data key created by `db:migrate`), `/api/me/api-keys` routes, `POST /api/me/ai/test`, real AI source on `/api/me`, env for the master key and Bedrock IAM credentials | #39 | `2957679` |
| P1-005 | Admin API: list, create, update users (status, role, shared-key access) with `tokenVersion` bump and self-protection | #38 | `4f3e619` |
| P1-008 | Static import so the Vercel function ships `mongodb-client-encryption` | #41 | `82783a0` |
| P1-009 | Shared AI test on Bedrock runs `us.amazon.nova-micro-v1:0`; no Anthropic-only options sent to Bedrock | #46 | `7489540` |
| P1-201 | Web: `useMe`, auth and admin guards, `/login`, sign-out, mock auth handlers | #37 | `5dd7897` |
| P1-202 | Web: `/settings` profile and AI access (source banner, key cards, Test AI access) | #42 | `49eb020` |
| P1-203 | Web: `/admin/users` table, create-user dialog, enable/disable, role, shared-key switch | #44 | `ed02cc6` |
| P1-007 | Coordination tooling 1.2.0 and skill 2.8.0: self-service claim extensions, test files covered by their source file, any developer may reconcile merges and record handoffs, one ticket in progress per developer | #43 | `41d3e7a` |

Process PRs into `phase/1`: #40 (graph revision 3: P1-007, P1-008), #45 (P1-009 definition; graph revision 4 in this closeout). The initial graph merged to `main` in #29.

## Acceptance criteria

| Criterion | Evidence | State |
|---|---|---|
| `pnpm check` passes | Local on `7489540`: exit 0. CI `pnpm check` success on `phase/1` | met |
| Scope tests exist and pass in the gate | Vitest 51 files / 743 tests, pytest 16; see "Numbers" | met |
| Preview: admin logs in, creates a learner, enables the shared key, learner's AI test succeeds through Bedrock | H3 passed (`extensa-io`, 2026-12-15) after P1-009 | met |
| Preview: a second learner's AI test succeeds through their own OpenAI key | Not run, by decision of `extensa-io` (only the shared Bedrock account is used for the hackathon); see "Deviations" | **deviation** |
| The flow works through the UI on desktop and Android | H3 passed (`extensa-io`, 2026-12-15) | met |
| Phase report written | This document | met |
| Verified non-author review and merge evidence; person verifies preview | Review: see "Review and merge evidence"; exceptions accepted by the coordinator. Preview: H3 passed | met (with accepted exceptions) |
| `STATUS.md` complete only with evidence | Set to complete after H3 and the coordinator's acceptance of review exceptions | met |

## Preview verification (agent-run, part of H3)

`phase/1` preview for `ed02cc6` (`dpl_HqV7YQy6wd4776XntCFab4iCb7oM`), 2026-12-15, through the Vercel CLI (deployment protection on):

| Check | Result |
|---|---|
| `GET /`, `/login`, `/settings`, `/admin/users` | 200, app shell HTML |
| `GET /api/lemmatize/health`, no token | 401 |
| `GET /api/health`, `/api/me`, `/api/me/api-keys`, `/api/admin/users`, `/api/nope` | **500 `internal_error`**: function log `Missing or invalid environment variables: MONGODB_URI`. The variable was updated in Vercel at 2026-12-15T16:50:48Z; the earlier value worked (P1-008 preview, below). |

After `MONGODB_URI` was corrected in Vercel (2026-12-15T20:37:59Z) and the preview redeployed (`dpl_Fwk3gD8gpV6HA4X8CKDTUtxL5971`, branch alias `parlot-git-phase-1-…`):

| Check | Result |
|---|---|
| `GET /api/health` | 200 `{"status":"ok","version":"ed02cc6","db":"ok"}`; 1.23 s first request, then 0.19–0.28 s over five warm requests |
| `GET /api/nope` | 404 `not_found` |
| `GET /api/me`, `/api/me/api-keys`, `/api/admin/users` without a session | 401 `unauthenticated` |
| `GET /api/lemmatize/health`, no token | 401 |

Logging in on the preview returned `403 forbidden`: the Origin check compares against `APP_ORIGIN`, which Preview shared with Production (`https://parlot-pi.vercel.app`). A Preview `APP_ORIGIN` scoped to the `phase/1` branch, set to the branch URL `https://parlot-git-phase-1-nestor-extensaios-projects.vercel.app`, fixed it (redeploy `dpl_GG2EAmehxs2nzdpgB3CB3Xe98uW4`): a login from the branch URL reaches the credential check (401 for unknown credentials), a login from the production origin gets 403, health 200 `db: ok`.

Earlier the same day, the P1-008 ticket-branch preview (`vercel deploy`, `f9a00cc`): `GET /api/health` 200 `{"status":"ok","version":"f9a00cc","db":"ok"}`; `/api/me` and `/api/me/api-keys` without a session 401; no `MODULE_NOT_FOUND`.

Local, real credentials (P1-004 verification by `extensa-io`): a learner with shared access got `200` from `POST /api/me/ai/test`, `source: shared`, `provider: bedrock`, `us.anthropic.claude-haiku-5-5`, 1242 ms.

The first learner AI test on the preview failed with Bedrock 403: the shared AWS account has no Marketplace subscription for `us.anthropic.claude-haiku-5-5`, while the same IAM keys work for Claude Haiku 4.5, Sonnet 4.5, 4.6 and 5, and Nova Micro and Lite. P1-009 moved the Bedrock `ping` model to `us.amazon.nova-micro-v1:0` (real gateway calls 411–737 ms) and the preview rebuilt at `7489540` (health 200, `db: ok`).

H3, owner `extensa-io`: admin login, learner creation with shared AI access, and the learner's AI test through Bedrock on the `phase/1` preview, on desktop and Android. Reported as passing by `extensa-io` on 2026-12-15.

## Deviations from the spec and why

- **Bedrock credentials are IAM access keys** (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`), not a Bedrock API key, by developer choice; the provider supports both. The env list in `AGENTS.md`, the P1-004 definition and the graph were updated (graph revision 2).
- **Bring-your-own-key preview check not run.** Only the shared Bedrock account is used for the hackathon (decision by `extensa-io`, 2026-12-15). The feature ships unchanged. Verified instead: a fake OpenAI key reached the real OpenAI API and returned `502 provider_error` (OpenAI 401); key storage, encryption at rest, `last4`-only responses, isolation and the AI test with stubbed providers are covered by tests.
- **`mongodb-client-encryption` needed two deployment fixes.** It is a root dependency so the bundle can resolve it (PR #39 review finding), and `api/index.ts` imports it statically so Vercel's file tracing ships it (P1-008); the driver loads it through an optional `require` that tracing does not follow.
- **Bedrock `ping` model is Amazon Nova Micro, not Claude Haiku 5.5** (P1-009): the shared AWS account has no Marketplace subscription for Haiku 5.5. Nova rejects Anthropic's `output_config` option, so Bedrock no longer receives it.
- **Coordination tooling changed mid-phase** (P1-007, graph revision 3): coordinator sign-off was removed where the tool's checks already protect other work. P1-007 is not a closeout prerequisite.
- **`apiKeys` documents store `createdAt`**, not in the design table, because `ApiKeySummary` returns it.

## Decisions

- `ping` models: OpenAI `gpt-6-luna` (reasoning off), Anthropic `claude-haiku-5-5` (effort low), Bedrock `us.amazon.nova-micro-v1:0` (US cross-region inference profile; base IDs reject on-demand calls; changed from Claude Haiku 5.5 in P1-009). Output budget 1024 tokens, so reasoning cannot consume the reply.
- Providers are created per call with every credential explicit: Bedrock gets `apiKey: ""` so a stray `AWS_BEARER_TOKEN_BEDROCK` cannot override IAM signing; OpenAI and Anthropic use fixed base URLs. Gateway errors carry reason, provider, model and HTTP status only. Defaults: one retry, 20 s timeout.
- Key vault `encryption.__keyVault` (unique partial index on `keyAltNames`); the namespace is cluster-wide, so every environment on the cluster uses the same `CSFLE_LOCAL_MASTER_KEY`. The app's Atlas user needs `readWrite` on `encryption`.
- The AI source on `/api/me` checks which keys exist without decrypting; decryption happens only inside the AI test call.
- Master key, Bedrock IAM credentials and `SESSION_SECRET` are required at startup; every developer has them.
- Preview and production share the `parlot` database and its key vault. Each `phase/<n>` preview needs its own branch-scoped `APP_ORIGIN` (its branch URL); otherwise the Origin check rejects logins on the preview. Set for `phase/1`.

## Open questions

| Question | Resolution |
|---|---|
| Does the AI SDK Bedrock provider accept a Bedrock API key? | Yes (`apiKey`, bearer). Not used: IAM access keys chosen (see "Deviations"). |
| Does `mongodb-client-encryption` load in the Vercel Node runtime? | Yes, once shipped with the function (root dependency plus static import, P1-008). Verified on a Vercel preview: health 200, no `MODULE_NOT_FOUND`. |
| Default `ping` models | See "Decisions". |
| Bedrock region | `us-east-1`. |

## Environment setup (H2)

Done by `extensa-io` with the agent on 2026-12-15:

- Preview env: `CSFLE_LOCAL_MASTER_KEY` (same value as Production), `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `SESSION_SECRET` (generated). Production env: the same, with its own generated `SESSION_SECRET`. Values were piped, never printed.
- Atlas user granted `readWrite` on `encryption`.
- `pnpm db:migrate` against the shared database: indexes on `users` and `apiKeys`, key vault index and `byok` data key.
- `pnpm seed:admin` against the shared database: bootstrap admin created.

## Review and merge evidence

From the coordination ledger (`ledger.json`, coordination branch, revision `3157523` or later):

| Ticket | PR | Author | Review evidence |
|---|---|---|---|
| P1-001 | #34 | mikikob-mongodb | `nraboy` approved verbally (Slack, relayed), including H1 contract agreement; merged by `nraboy`; no GitHub approval |
| P1-002 | #35 | mikikob-mongodb | `extensa-io` approved verbally, relayed after the merge; no GitHub approval |
| P1-003 | #36 | extensa-io | Reported approved; merged by non-author `mikikob-mongodb`; no GitHub approval |
| P1-004 | #39 | extensa-io | GitHub approval by `nraboy` on the final head |
| P1-005 | #38 | mikikob-mongodb | GitHub approval by `extensa-io` on the final head |
| P1-007 | #43 | extensa-io | GitHub approval by `nraboy` on the final head; one CodeRabbit minor finding declined on the thread |
| P1-008 | #41 | extensa-io | Merged by the author before review; `nraboy` commented "Reviewed, LGTM" after the merge |
| P1-009 | #46 | extensa-io | GitHub approval by `mikikob-mongodb` on the final head |
| P1-201 | #37 | nraboy | GitHub approval by `mikikob-mongodb` on the final head; reconciled externally (no handoff recorded) |
| P1-202 | #42 | nraboy | GitHub approval by `extensa-io` on the final head |
| P1-203 | #44 | nraboy | GitHub approval by `mikikob-mongodb` on the final head |

Exceptions to "verified human non-author review": P1-001, P1-002 and P1-003 have no GitHub approval (verbal or relayed approval, non-author merge); P1-008 was reviewed after the merge. Coordinator `extensa-io` accepted them as satisfying the criterion on 2026-12-15.

## Dependency versions

Node 26.15.0, pnpm 12.29.0, Python 3.12.8, uv 0.13.14 (unchanged from Phase 0).

Added in Phase 1 (npm): ai 7.1.5, @ai-sdk/amazon-bedrock 5.0.161, @ai-sdk/openai 4.0.134, @ai-sdk/anthropic 4.0.120, mongodb-client-encryption 7.2.2 (also a root dependency), @fastify/cookie 11.1.5, @fastify/rate-limit 11.3.0, jose 6.3.1, @node-rs/argon2 2.2.2 (also a root dependency), react-hook-form 7.93.0, @hookform/resolvers 7.0.16. Coordination tooling 1.2.0; `phase-build` skill 2.8.0. Exact resolutions in `pnpm-lock.yaml`.

## Numbers

| Measure | Value |
|---|---|
| Vitest | 51 files, 743 tests, 8.3 s (local, `7489540`) |
| pytest | 16 tests, 0.30 s |
| Coordination tooling | 28 tests, 75 s (real temporary Git repositories) |
| Full `pnpm check` | 25 s local |
| Tests by step | 279 (Phase 0) → 425 (P1-001) → 475 (P1-003) → 635 (P1-004) → 743 (`ed02cc6`) |
| Test files by package | contracts 9, db 7, ai 2, server 13, web 20 |
| AI test, shared Bedrock, real credentials | 1242 ms (Claude Haiku 5.5, local, before the subscription failure); 411–737 ms (Nova Micro, gateway, three calls) |
| Preview `/api/health` | 1.23 s first request (cold start), then 0.19–0.28 s over five warm requests |

## Follow-ups

- A gate check that every module the API bundle leaves external resolves from `api/` and is traced into the function (both Vercel failures this phase were of this kind).
- Set a branch-scoped Preview `APP_ORIGIN` when each new `phase/<n>` branch is created.
- `scripts/db-migrate.ts` prints only the index summary; also print the data-key outcome.
- H4 (owner `extensa-io`): after release to `main`, production serves the same endpoints. Production picks up the current Vercel env (including the corrected `MONGODB_URI`) at its next deployment.

## Article capture

Not applicable: the project is not documented as an article series.
