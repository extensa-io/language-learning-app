# Phase 1a Accounts and gateway

Goal: Invite-based accounts with roles and sessions, admin user and usage management APIs, encrypted bring-your-own keys, and the model gateway with usage metering and budgets.

Depends on: Phase 0 released to `main` (Phase 0a and 0b complete: check gate, CI, Vercel pipeline, `buildApp`, db client, migrate script, web shell).

Track: A (platform). Ticket branches `phase/1a-<ticket-id>-<topic>` from `phase/1`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-1/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. The first ticket delivers the contracts below, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference; obtain consumer agreement before schema coding and review/merge before API/UI implementation. Split remaining work into dependency-linked, non-overlapping owned tickets. Map every acceptance criterion to a ticket or named human checkpoint; ticket progress never substitutes for track completion.

## In scope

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

## Out of scope

- Any screen (Phase 1b).
- Email sending, self-service signup, password reset by email.
- Gateway tasks other than `ping`.

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/1`: the bootstrap admin accepts an invite and logs in, invites a learner, enables the shared key for them, and the learner's AI test succeeds through Bedrock; a second learner adds an OpenAI key and the AI test succeeds through BYOK; usage for both appears in the admin usage report.
- The phase report is written to `.specs/language-learning-app/reports/phase-1a-accounts-and-gateway.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.

## Open questions

- Confirm that the AI SDK Bedrock provider accepts a Bedrock API key (bearer token); if not, use IAM access keys and update the env list.
- Confirm that `mongodb-client-encryption` loads in the Vercel Node runtime; record bundle impact.
- Default models per provider and task for `ping`, and their prices in `pricing.ts`.
- Bedrock region for the shared key.
