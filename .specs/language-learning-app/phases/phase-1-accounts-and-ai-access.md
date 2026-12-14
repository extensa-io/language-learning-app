# Phase 1 Accounts and AI access

Goal: Admin-created accounts with roles and sessions, admin user management, encrypted bring-your-own keys, and the model gateway. Screens for logging in and out, managing profile and API keys with an AI access test, and admin management of users and shared-key access.

Depends on: Phase 0 released to `main` (Phase 0 complete: check gate, CI, Vercel pipeline, `buildApp`, db client, migrate script, web shell).

Ticket branches: `phase/1-<ticket-id>-<topic>` from `phase/1` (lowercase ticket ID, for example `phase/1-p1-001-contracts`).

Scope note (revision 2, approved by `extensa-io` on 2026-12-14 to fit the hackathon calendar): invites, usage metering, shared-key budgets, the admin usage report, and user timezones are removed. Accounts are created directly by an admin. The shared Bedrock key is gated only by the per-user admin switch; spend is capped outside the app with an AWS Budgets alert on the Bedrock account.

## Ticket execution

Three developers share one approved backlog under `tickets/phase-1/`, with IDs such as `P1-001`. Any confirmed developer may claim an eligible ticket; one session implements one claimed ticket after separate build-plan approval. Follow AGENTS.md for the authoritative ledger, atomic ticket/resource claims, allowed paths, shared-file coordination, agent pushes/PR creation, human review/merge, and coordinator-owned phase closeout. There are no architectural ownership tracks or blanket platform-before-experience merge rules.

Map every scope item and acceptance criterion below to a ticket or named human checkpoint. Reserve overlapping paths and named shared resources atomically, including `workspace-dependencies` for manifest/lockfile changes. Required dependencies merge first; independent tickets may proceed concurrently. API consumers use schema-validated MSW fixtures but require the real local API before final review. Ticket progress never substitutes for phase completion.

## Required handoffs

The required contract ticket delivers the schemas below, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference. A human non-author consumer agrees on the behavior through the contract PR review; human review/merge comes before affected API/UI implementation.

API-consuming experience tickets depend on this phase's reviewed contract PR merged into `phase/1` (`auth.ts`, `admin.ts`, `apiKeys.ts`, `ai.ts`). Pin the merged baseline in dependent tickets. Request contract amendments through a separate reviewed ticket rather than changing schemas silently in implementation.

## In scope

### Platform capabilities

1. Contracts pull request first, in `packages/contracts`:
   - `auth.ts`: `LoginRequest` (email, password), `SessionUser` (id, email, displayName, role), `MeResponse` (`user` plus `ai { source: byok | shared | none }`), `MeUpdate` (displayName).
   - `admin.ts`: `UserSummary` (id, email, displayName, role, status, sharedKeyEnabled), `UserCreate` (email, displayName, role, password with minimum 12 characters), `UserUpdate` (status, role, sharedKeyEnabled; all optional, at least one).
   - `apiKeys.ts`: `ApiKeyPut` (key string), `ApiKeySummary` (provider, last4, createdAt), provider enum `openai | anthropic`.
   - `ai.ts`: `AiTestResult` (ok, source, provider, model, latencyMs) or a typed error.
2. Collections and indexes in `packages/db` (schemas and `indexes.ts`): `users` (unique email), `apiKeys` (unique `{ userId, provider }`), `encryption.__keyVault`.
3. Auth in `apps/server`:
   - `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`, `PATCH /api/me`.
   - Session per design.md Locked decision 4 using `jose`; a plugin that verifies the token, loads the user, rejects disabled users and stale `tokenVersion`, and exposes `request.session`.
   - `requireRole('admin')` preHandler; Origin check for non-GET requests against `APP_ORIGIN`.
   - Login rate limit: 5 attempts per minute per email and IP.
   - Passwords hashed with argon2id.
4. `pnpm seed:admin`: creates the admin user for `BOOTSTRAP_ADMIN_EMAIL` with a generated password, printed once; idempotent (does nothing when the user exists).
5. Admin API (all `requireRole('admin')`):
   - `GET /api/admin/users`, `POST /api/admin/users` (creates an active user with the given password), `PATCH /api/admin/users/:id` (status, role, sharedKeyEnabled; status or role changes increment `tokenVersion`; an admin cannot disable or demote themselves).
6. Bring-your-own keys:
   - `GET /api/me/api-keys`, `PUT /api/me/api-keys/:provider`, `DELETE /api/me/api-keys/:provider`.
   - Explicit encryption with `mongodb-client-encryption`, local KMS provider from `CSFLE_LOCAL_MASTER_KEY`, data key alt name `byok` created by migrate if absent, random algorithm.
7. Gateway in `packages/ai` per design.md Model gateway:
   - Provider adapters for Bedrock (shared key), OpenAI and Anthropic (BYOK) behind one interface; `models.ts`.
   - Key resolution: the user's own key (OpenAI, then Anthropic), else Bedrock when `sharedKeyEnabled`, else `needs_api_key` without calling a provider.
   - Model output parsed with the task's Zod schema; invalid output returned as `provider_error`.
   - Tasks implemented in this phase: `ping` only. Other task names exist as types only when their phase adds them.
8. `POST /api/me/ai/test` runs `ping` through the gateway and returns `AiTestResult`. `GET /api/me` includes the resolved `ai` source.
9. Env schema additions: `SESSION_SECRET`, `CSFLE_LOCAL_MASTER_KEY`, `BEDROCK_API_KEY`, `BEDROCK_REGION`, `BOOTSTRAP_ADMIN_EMAIL`.
10. Tests (real test database; provider adapters stubbed at their HTTP boundary):
    - Login success and failure; rate limit triggers on the sixth attempt; seed creates the admin once.
    - Disabling a user invalidates an existing session on the next request; changing role does the same.
    - A learner session gets 403 on every admin route; a forged cookie or a token signed with another secret is rejected; a request body containing `role` cannot change the caller's role.
    - Admin create user: duplicate email is `conflict`; password policy; self-disable and self-demote rejected.
    - Origin check rejects a cross-origin POST.
    - Isolation with two users: neither can list, replace, or delete the other's API keys, and `GET /api/me` never returns the other's data.
    - Encryption: the stored `encryptedKey` is BinData subtype 6, the raw document contains no plaintext substring of the key, and API responses expose only `last4`.
    - Gateway key resolution matrix: BYOK present, shared enabled, shared disabled and no key; the provider is not called in the failure case. Invalid model output yields `provider_error`.
    - Zod boundary tests for every new contract schema, valid and invalid.

### Experience capabilities

1. Session handling: `useMe` query, an auth guard that redirects to `/login`, an admin guard that hides admin navigation and routes for learners (cosmetic only; the server enforces).
2. `/login` and logout from the account menu.
3. `/settings`:
   - Profile: display name.
   - AI access: the current source (your key, shared, none); per-provider key entry for OpenAI and Anthropic showing only `last4` after save, with replace and delete; a "Test AI access" button showing provider, model, latency, or a typed error with guidance.
4. `/admin/users`: table with email, name, role, status, and shared-key switch; a create-user dialog (email, name, role, password); enable and disable with a confirmation dialog; role change.
5. Navigation gains Settings, and Admin for admins.
6. Tests (MSW handlers built from contract fixtures):
   - Login success and failure messages; guard redirects for unauthenticated users; learners never see admin navigation.
   - API key form: validation, the saved key never renders back, delete flow.
   - AI test shows success and each typed error (`needs_api_key`, `provider_error`).
   - Admin: create user, toggling shared key sends the right PATCH; disable requires confirmation.

## Out of scope

- Invites, email sending, self-service signup, password reset.
- Usage metering, budgets, cost estimates, and admin usage reporting.
- User timezones (the app uses UTC day boundaries).
- Gateway tasks other than `ping`.
- Any learning feature.

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/1`: the seeded admin logs in, creates a learner, enables the shared key for them, and the learner's AI test succeeds through Bedrock; a second learner adds an OpenAI key and the AI test succeeds through BYOK.
- The flow above works entirely through the UI on the Vercel preview of `phase/1`, on a desktop browser and on Android.
- The phase report is written to `.specs/language-learning-app/reports/phase-1-accounts-and-ai-access.md` (contents defined in AGENTS.md).
- All required tickets have verified non-author review and merge evidence, and a person verifies the complete phase preview end to end.
- `STATUS.md` marks the phase `complete` only after the required evidence is recorded.

## Open questions

- Confirm that the AI SDK Bedrock provider accepts a Bedrock API key (bearer token); if not, use IAM access keys and update the env list.
- Confirm that `mongodb-client-encryption` loads in the Vercel Node runtime; record bundle impact.
- Default models per provider for `ping`.
- Bedrock region for the shared key.
