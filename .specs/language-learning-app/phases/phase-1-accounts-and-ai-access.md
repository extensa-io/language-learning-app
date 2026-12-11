# Phase 1 Accounts and AI access

Goal: Invite-based accounts with roles and sessions, admin user and usage management APIs, encrypted bring-your-own keys, and the model gateway with usage metering and budgets. Screens for accepting invites, logging in and out, managing profile and API keys with an AI access test, and admin management of users, invites, shared-key access, budgets, and usage.

Depends on: Phase 0 released to `main` (Phase 0 complete: check gate, CI, Vercel pipeline, `buildApp`, db client, migrate script, web shell).

Ticket branches: `phase/1-<ticket-id>-<topic>` from `phase/1` (lowercase ticket ID, for example `phase/1-p1-001-contracts`).

## Ticket execution

Three developers share one approved backlog under `tickets/phase-1/`, with IDs such as `P1-001`. Any confirmed developer may claim an eligible ticket; one session implements one claimed ticket after separate build-plan approval. Follow AGENTS.md for the authoritative ledger, atomic ticket/resource claims, allowed paths, shared-file coordination, agent pushes/PR creation, human review/merge, and coordinator-owned phase closeout. There are no architectural ownership tracks or blanket platform-before-experience merge rules.

Map every scope item and acceptance criterion below to a ticket or named human checkpoint. Reserve overlapping paths and named shared resources atomically, including `workspace-dependencies` for manifest/lockfile changes. Required dependencies merge first; independent tickets may proceed concurrently. API consumers use schema-validated MSW fixtures but require the real local API before final review. Ticket progress never substitutes for phase completion. Automatic concurrent claiming stays disabled until the approved coordination tooling and private shared ledger are operational.

## Required handoffs

The required contract ticket delivers the schemas below, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference. Obtain human non-author consumer agreement before schema coding and human review/merge before affected API/UI implementation.

API-consuming experience tickets depend on this phase's reviewed contract PR merged into `phase/1` (`auth.ts`, `admin.ts`, `apiKeys.ts`, `ai.ts`). Pin the merged baseline in dependent tickets. Request contract amendments through a separate reviewed ticket rather than changing schemas silently in implementation.

## In scope

### Platform capabilities

1. Contracts pull request first, in `packages/contracts`:
   - `auth.ts`: `LoginRequest`, `InviteAcceptRequest` (token, displayName, password with minimum 12 characters), `InvitePreview` (email, expired flag), `SessionUser` (id, email, displayName, role, timezone), `MeResponse` (`user` plus `ai { source: byok | shared | none, budgetRemainingUsd? }`), `MeUpdate` (displayName, timezone as an IANA name).
   - `admin.ts`: `UserSummary` (id, email, displayName, role, status, `sharedKey`, `monthSpendUsd`), `InviteCreate` (email, role), `InviteCreated` (link, expiresAt), `UserUpdate` (status, role, sharedKey), `UsageQuery` (from, to, groupBy: user | feature | model), `UsageReport` (rows of key, calls, inputTokens, outputTokens, costUsd).
   - `apiKeys.ts`: `ApiKeyPut` (key string), `ApiKeySummary` (provider, last4, createdAt), provider enum `openai | anthropic`.
   - `ai.ts`: `AiTestResult` (ok, source, provider, model, latencyMs) or a typed error.
2. Collections and indexes in `packages/db` (schemas and `indexes.ts`): `users`, `invites` (TTL on `expiresAt`), `apiKeys`, `encryption.__keyVault`, `usage` (time-series, created by migrate).
3. Auth in `apps/server`:
   - `GET /api/auth/invites/:token` returns `InvitePreview`; `POST /api/auth/invites/accept` creates the user, marks the invite used, starts a session.
   - `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`, `PATCH /api/me`.
   - Session per design.md Locked decision 4 using `jose`; a plugin that verifies the token, loads the user, rejects disabled users and stale `tokenVersion`, and exposes `request.session`.
   - `requireRole('admin')` preHandler; Origin check for non-GET requests against `APP_ORIGIN`.
   - Login rate limit: 5 attempts per minute per email and IP.
   - Invite tokens: 32 random bytes, stored as sha256, 7-day expiry, single use.
4. `pnpm seed:admin`: creates an admin invite for `BOOTSTRAP_ADMIN_EMAIL` and prints the link.
5. Admin API (all `requireRole('admin')`):
   - `GET /api/admin/users`, `POST /api/admin/invites` (returns the link once; no email is sent), `PATCH /api/admin/users/:id` (status, role, sharedKey; status or role changes increment `tokenVersion`; an admin cannot disable or demote themselves).
   - `GET /api/admin/usage` aggregating `usage` by the requested grouping and date range.
6. Bring-your-own keys:
   - `GET /api/me/api-keys`, `PUT /api/me/api-keys/:provider`, `DELETE /api/me/api-keys/:provider`.
   - Explicit encryption with `mongodb-client-encryption`, local KMS provider from `CSFLE_LOCAL_MASTER_KEY`, data key alt name `byok` created by migrate if absent, random algorithm.
7. Gateway in `packages/ai` per design.md Model gateway:
   - Provider adapters for Bedrock (shared key), OpenAI and Anthropic (BYOK) behind one interface; `models.ts` and `pricing.ts`.
   - Key resolution, budget check from the current month's `shared` usage, typed results (`needs_api_key`, `budget_exceeded`, `provider_error`).
   - Usage recording for every call; model output parsed with the task's Zod schema, invalid output returned as `provider_error`.
   - Tasks implemented in this phase: `ping` only. Other task names exist as types only when their phase adds them.
8. `POST /api/me/ai/test` runs `ping` through the gateway and returns `AiTestResult`. `GET /api/me` includes the resolved `ai` source.
9. Env schema additions: `SESSION_SECRET`, `CSFLE_LOCAL_MASTER_KEY`, `BEDROCK_API_KEY`, `BEDROCK_REGION`, `BOOTSTRAP_ADMIN_EMAIL`.
10. Tests (real test database; provider adapters stubbed at their HTTP boundary):
    - Invite preview, accept, expired, already used, wrong token; password policy; duplicate email.
    - Login success and failure; rate limit triggers on the sixth attempt.
    - Disabling a user invalidates an existing session on the next request; changing role does the same.
    - A learner session gets 403 on every admin route; a forged cookie or a token signed with another secret is rejected; a request body containing `role` cannot change the caller's role.
    - Origin check rejects a cross-origin POST.
    - Isolation with two users: neither can list, replace, or delete the other's API keys, and `GET /api/me` never returns the other's data.
    - Encryption: the stored `encryptedKey` is BinData subtype 6, the raw document contains no plaintext substring of the key, and API responses expose only `last4`.
    - Gateway key resolution matrix: BYOK present, shared enabled within budget, shared enabled over budget, shared disabled and no key; the provider is not called in the two failure cases.
    - Usage recorded with the right `keySource`, tokens, and cost for each successful call; invalid model output yields `provider_error`.
    - Admin usage aggregation over seeded events for two users, grouped each way, with date bounds respected.
    - Admin usage responses contain no content fields, only metadata (invariant 5).
    - Zod boundary tests for every new contract schema, valid and invalid.

### Experience capabilities

1. Session handling: `useMe` query, an auth guard that redirects to `/login`, an admin guard that hides admin navigation and routes for learners (cosmetic only; the server enforces).
2. `/invite/:token`: shows the invited email, handles expired and used invites, sets display name and password with client-side validation from the contracts schema, then lands on Home.
3. `/login` and logout from the account menu.
4. `/settings`:
   - Profile: display name and timezone (defaulting to the browser's timezone on first visit, saved explicitly).
   - AI access: the current source (your key, shared, none) with remaining shared budget when relevant; per-provider key entry for OpenAI and Anthropic showing only `last4` after save, with replace and delete; a "Test AI access" button showing provider, model, latency, or a typed error with guidance.
5. `/admin/users`: table with email, name, role, status, shared-key switch, monthly budget input, and this month's spend; invite dialog that shows the link once with a copy button; enable and disable with a confirmation dialog; role change.
6. `/admin/usage`: date range picker (this month by default), group-by tabs (user, feature, model), table with calls, tokens, and cost, and horizontal CSS bars for cost. Label this as direct model-gateway usage; Atlas-managed embedding charges are billed separately by Atlas and excluded from this report and shared Bedrock budgets.
7. Navigation gains Settings, and Admin for admins.
8. Tests (MSW handlers built from contract fixtures):
   - Invite acceptance: valid, expired, used, and password validation errors.
   - Login success and failure messages; guard redirects for unauthenticated users; learners never see admin navigation.
   - API key form: validation, the saved key never renders back, delete flow.
   - AI test shows success and each typed error (`needs_api_key`, `budget_exceeded`, `provider_error`).
   - Admin: toggling shared key and saving a budget send the right PATCH; disable requires confirmation; usage view renders each grouping.

## Out of scope

- Email sending, self-service signup, password reset by email.
- Gateway tasks other than `ping`.
- Any learning feature.

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/1`: the bootstrap admin accepts an invite and logs in, invites a learner, enables the shared key for them, and the learner's AI test succeeds through Bedrock; a second learner adds an OpenAI key and the AI test succeeds through BYOK; usage for both appears in the admin usage report.
- The API preview flow above works entirely through the UI on the Vercel preview of `phase/1`, on a desktop browser and on Android.
- The phase report is written to `.specs/language-learning-app/reports/phase-1-accounts-and-ai-access.md` (contents defined in AGENTS.md).
- All required tickets have verified human non-author review and merge evidence, and a person verifies the complete phase preview end to end.
- `STATUS.md` marks the phase `complete` only after the required evidence is recorded.

## Open questions

- Confirm that the AI SDK Bedrock provider accepts a Bedrock API key (bearer token); if not, use IAM access keys and update the env list.
- Confirm that `mongodb-client-encryption` loads in the Vercel Node runtime; record bundle impact.
- Default models per provider and task for `ping`, and their prices in `pricing.ts`.
- Bedrock region for the shared key.
