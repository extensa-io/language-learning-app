# 04 Typed API client and mock data

Status: ready. Roadmap items: Typed API Client, Test Harness, API Status Card.

Phase: 1, Accounts and AI access.

**Phase 0 already delivers a typed API client and the status card.** This spec extends them with browser-mode mock data, fixtures, simulated conditions, and query hooks, and it is the first frontend work of Phase 1.

## Goal

One typed, validated way for screens to talk to the API, and a mock backend good enough to build and test every screen before the real API exists. Swapping to the real backend later is an import change plus turning mocking off.

## Depends on

- 01 App shell (MSW wiring, test setup).

## In scope

### API client

1. **Fetch wrapper** in `src/api/client.ts`. JSON only, same-origin requests with credentials included, relative `/api` paths, and an abort timeout. Methods for GET, POST, PATCH, and DELETE.
2. **Every response is parsed with a Zod schema** passed by the caller. The client never returns unvalidated data.
3. **Result type.** The client returns `Result<T, ApiError>` shaped as `{ ok: true, value } | { ok: false, error }`, mirroring the design doc. Error codes are the design doc's set: `validation_error`, `not_found`, `forbidden`, `unauthenticated`, `conflict`, `needs_api_key`, `budget_exceeded`, `provider_error`, `rate_limited`. Two client-only codes are added: `network_error` (request failed or timed out) and `invalid_response` (the body did not match its schema). The error carries a user-safe message; raw server detail is never shown.
4. **Error mapping.** One place turns an HTTP status and error body into an `ApiError`. A response with an unknown shape becomes `invalid_response`, never a thrown exception.
5. **Unauthenticated signal.** An `unauthenticated` result triggers a single app-level handler (registered by the guards ticket) so any screen can rely on a redirect to login without per-call code. This ticket provides the hook point only.
6. **No secrets or tokens in the client.** The session is an httpOnly cookie handled by the browser; the client does not read or store it.

### Schemas

7. **Local schemas** in `src/api/schemas/`, one file per resource, Zod as the type source with types derived by `z.infer`. Shaped to match the design doc's data model. This ticket defines only: health, current user (`me`: id, email, display name, role, timezone), and the shared result and error schemas. Later tickets add their own resources the same way.
8. A short note in the folder's README that these are placeholders to be replaced by the shared contract schemas, and that replacement is an import swap.

### Query hooks

9. **Typed TanStack Query hooks** per resource (`useHealth`, `useMe` in this ticket) in `src/api/hooks/`. Hooks are the only way screens reach the API; components never call the client directly.
10. **Query-key convention.** A key factory per resource (for example `meKeys.all`, `healthKeys.all`) so invalidation is consistent. Documented in the folder's README.
11. Hooks unwrap the `Result` so screens receive either data or a typed error object; mutation hooks follow the same pattern and surface typed errors for forms and toasts.

### Mock backend

12. **Handlers** in `src/mocks/handlers/`, one file per resource, built on the same local schemas. Handler responses are validated against those schemas in tests so mocks cannot drift.
13. **Fixtures** in `src/mocks/fixtures/`: realistic named data sets (for example a learner, an admin) that handlers and tests share. Includes the four launch languages with their BCP 47 codes.
14. **Stateful mocks.** An in-memory store behind the handlers so mutations behave realistically within a session (create then list shows the new item). State resets on every page reload; nothing is persisted.
15. **Simulated conditions.** Controlled by URL parameters in the browser and by helper functions in tests:
    - `?mock=slow` adds latency (default 1500 ms, configurable, for example `?mock=slow:3000`).
    - `?mock=error:<code>` makes the next requests fail with any typed error code (for example `?mock=error:rate_limited`).
    - `?mock=empty` returns empty collections.
    - `?user=admin` or `?user=learner` switches the mock user (consumed by layout and later guards).
    - Parameters can target one resource (for example `?mock=error:server&on=health`). Exact syntax is finalized in the implementation ticket.
16. **Dev indicator.** When mocking is on, a small unobtrusive badge shows "Mock data" (and the active simulated condition) so nobody mistakes mock mode for the real API. Not rendered in production builds.

### Health view

17. **API status card** on Home, fed by `useHealth`, with states: loading, ok, database down, unreachable, and invalid response. Uses the design system card and badge. Replaces the plain fetch in the 01 placeholder.

### Test harness

18. **Helpers** extending the 01 setup: `renderWithProviders` accepts a mock user and initial route; helpers to override a single handler for one test, force an error code, and assert that handler responses validate against their schemas.

### Tests

19. - Client returns `ok` with parsed data for a valid response.
    - A malformed body returns `invalid_response`.
    - Each HTTP error status maps to the right error code; a network failure returns `network_error`; a timeout does the same.
    - `unauthenticated` calls the registered handler exactly once.
    - Hooks expose loading, data, and typed error states.
    - Status card renders each of its five states.
    - Simulated latency and forced errors work through both the URL parameter and the test helper.
    - Stateful mock: a created item appears in the next list call and resets between tests.
    - Every mock handler response validates against its schema.

## Out of scope

- Resource schemas, hooks, and handlers beyond health and `me` (each feature ticket adds its own).
- Login, logout, and guard behavior (Session and Route Guards ticket).
- Real API verification and contract alignment (later, when the backend exists).
- Retry and offline queueing.

## Conventions

- Zod schemas are the single type source; named exports; no `any`.
- Components import hooks, never the client or `fetch` (lint-enforced).
- Mock mode starts signed in as a learner by default; `?user=admin` switches to the admin.
- Mock data lives only under `src/mocks/`.

## Acceptance criteria

- With mocks on, Home shows the status card with data from the mock health handler; each simulated condition produces the matching card state and nothing crashes.
- With mocks off against a running API, the same code path works with no component changes (verified manually once the API exists; until then, the proxy target is exercised).
- No component imports `fetch` or the client directly, enforced by an ESLint restricted-imports rule scoped to component and page folders (added as an override in `apps/web`).
- All error codes in the design doc plus the two client-only codes are handled and tested.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: mock state resets on reload; mock mode starts signed in as a learner (revisit with a sign-in shortcut in the auth spec); direct fetch in components is blocked by lint.
