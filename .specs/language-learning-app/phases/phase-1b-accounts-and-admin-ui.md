# Phase 1b Accounts and admin UI

Goal: Screens for accepting invites, logging in and out, managing profile and API keys with an AI access test, and admin management of users, invites, shared-key access, budgets, and usage.

Depends on: Phase 0b complete; Phase 1a contracts pull request merged into `phase/1` (`auth.ts`, `admin.ts`, `apiKeys.ts`, `ai.ts`).

Track: B (experience). Ticket branches `phase/1b-<ticket-id>-<topic>` from `phase/1`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-1/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. Participate in consumer contract agreement before schema coding; implementation tickets depend on the reviewed contract merge and pin its commit. Use schema-validated fixtures with MSW; request amendments through separate Track A contract tickets. Coordinate root lockfile changes through linked Track A tooling tickets. API-consuming tickets require real-local-API verification before final review. Map all acceptance criteria to tickets or named human checkpoints; ticket progress never substitutes for track completion.

## In scope

1. Session handling: `useMe` query, an auth guard that redirects to `/login`, an admin guard that hides admin navigation and routes for learners (cosmetic only; the server enforces).
2. `/invite/:token`: shows the invited email, handles expired and used invites, sets display name and password with client-side validation from the contracts schema, then lands on Home.
3. `/login` and logout from the account menu.
4. `/settings`:
   - Profile: display name and timezone (defaulting to the browser's timezone on first visit, saved explicitly).
   - AI access: the current source (your key, shared, none) with remaining shared budget when relevant; per-provider key entry for OpenAI and Anthropic showing only `last4` after save, with replace and delete; a "Test AI access" button showing provider, model, latency, or a typed error with guidance.
5. `/admin/users`: table with email, name, role, status, shared-key switch, monthly budget input, and this month's spend; invite dialog that shows the link once with a copy button; enable and disable with a confirmation dialog; role change.
6. `/admin/usage`: date range picker (this month by default), group-by tabs (user, feature, model), table with calls, tokens, and cost, and horizontal CSS bars for cost.
7. Navigation gains Settings, and Admin for admins.
8. Tests (MSW handlers built from contract fixtures):
   - Invite acceptance: valid, expired, used, and password validation errors.
   - Login success and failure messages; guard redirects for unauthenticated users; learners never see admin navigation.
   - API key form: validation, the saved key never renders back, delete flow.
   - AI test shows success and each typed error (`needs_api_key`, `budget_exceeded`, `provider_error`).
   - Admin: toggling shared key and saving a budget send the right PATCH; disable requires confirmation; usage view renders each grouping.

## Out of scope

- Any learning feature.
- Files outside `apps/web/`.

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- The flow in Phase 1a's preview acceptance criterion works entirely through the UI on the Vercel preview of `phase/1`, on a desktop browser and on Android.
- The phase report is written to `.specs/language-learning-app/reports/phase-1b-accounts-and-admin-ui.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.
