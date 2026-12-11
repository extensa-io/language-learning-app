# 04 Typed API client and mock data

Status: ready. Roadmap items: Typed API Client, Test Harness, API Status Card.

Phase: split. The client, health hook, status card and mock plumbing belong to Phase 0 (items 1 to 6, 9 for `useHealth`, 10 to 15, 16 to 19 for health). `useMe`, the unauthenticated handler wiring and the mock user belong to Phase 1, after the Phase 1 contract baseline is merged.

**This is a detail reference for the Phase 0 and Phase 1 tickets, not a separate backlog.** Phase 0 already delivers a typed API client and the status card; this spec adds detail for them. Where it differs from a Phase ticket, the ticket and the shared contracts win and the difference is raised with the ticket owners.

## Goal

One typed, validated way for screens to talk to the API, and a mock backend good enough to build and test every screen before the real API exists. Swapping to the real backend later is an import change plus turning mocking off.

## Depends on

- 01 App shell (MSW wiring, test setup).
- 02 Design system (status card uses its card and badge).
- The merged contract baseline in `packages/contracts` for every schema used here (health and result types in Phase 0; `auth.ts` `MeResponse` in Phase 1). Work on a resource starts after its contract PR is merged.

## In scope

### API client

1. **Fetch wrapper** in `src/api/client.ts`. JSON requests and responses, plus an explicit no-body success path: a 204 (or empty body) is a success only when the caller passes a `noContent` marker instead of a schema (used by logout and DELETE), and is `invalid_response` otherwise.  same-origin requests with credentials included, relative `/api` paths, and an abort timeout. Methods for GET, POST, PATCH, and DELETE.
2. **Every response is parsed with a Zod schema** passed by the caller. The client never returns unvalidated data.
3. **Result type.** The client returns `Result<T, ApiError>` shaped as `{ ok: true, value } | { ok: false, error }`, mirroring the design doc. Error codes are the design doc's set: `validation_error`, `not_found`, `forbidden`, `unauthenticated`, `conflict`, `needs_api_key`, `budget_exceeded`, `provider_error`, `rate_limited`. Two client-only codes extend this set inside `apps/web` only: `network_error` (request failed or timed out) and `invalid_response` (the body did not match its schema). They never appear in the shared contracts or in server responses. The Phase 0 acceptance test currently expects `validation_error` for a malformed payload; that test must be aligned with this extension (a malformed success body is `invalid_response`; `validation_error` stays reserved for a server 400/422), which is raised with the Phase 0 ticket owners. The error carries a user-safe message; raw server detail is never shown.
4. **Error mapping.** One place turns an HTTP status and error body into an `ApiError`. A response with an unknown shape becomes `invalid_response`, never a thrown exception.
5. **Unauthenticated signal.** An `unauthenticated` result triggers a single app-level handler (registered by the guards ticket) so any screen can rely on a redirect to login without per-call code. This ticket provides the hook point only.
6. **No secrets or tokens in the client.** The session is an httpOnly cookie handled by the browser; the client does not read or store it.

### Schemas

7. **Shared contract schemas only.** The client, hooks, handlers and fixtures import schemas and types from `packages/contracts`. No local copies, placeholders or "replace later" schemas are created in `apps/web`. If a needed schema does not exist, request it through a contract ticket and wait for its merge. Web-only types (for example `ApiError` with the two client-only codes) live in `src/api/`.
8. **Validated fixtures.** Mock responses are built from the contract package's schema-validated fixtures where they exist; any web-only fixture is validated against the contract schema in a test.

### Query hooks

9. **Typed TanStack Query hooks** per resource (`useHealth`, `useMe` in this ticket) in `src/api/hooks/`. Hooks are the only way screens reach the API; components never call the client directly.
10. **Query-key convention.** A key factory per resource (for example `meKeys.all`, `healthKeys.all`) so invalidation is consistent. Documented in the folder's README.
11. Hooks unwrap the `Result` so screens receive either data or a typed error object; mutation hooks follow the same pattern and surface typed errors for forms and toasts.

### Mock backend

12. **Handlers** in `src/mocks/handlers/`, one file per resource, built on the contract schemas. Handlers hold behaviour (routing, state changes, simulated conditions); they do not define data. Handler responses are validated against the contract schemas in tests so mocks cannot drift.
13. **Fixtures** in `src/mocks/fixtures/` hold all mock data: realistic named data sets (for example a learner, an admin) that handlers and tests share. Includes the four launch languages with their BCP 47 codes.
14. **Stateful mocks.** An in-memory store behind the handlers so mutations behave realistically within a session (create then list shows the new item). State resets on every page reload; nothing is persisted.
15. **Simulated conditions.** Controlled by URL parameters in the browser and by helper functions in tests:
    - `?mock=slow` adds latency (default 1500 ms, configurable, for example `?mock=slow:3000`).
    - `?mock=error:<code>` makes requests fail with a declared error code, using its contract status (for example `?mock=error:rate_limited`).
    - `?mock=http:<status>` makes requests fail with a bare HTTP status and no valid error body (for example `?mock=http:500`), to exercise `invalid_response` and generic failure handling.
    - `?mock=network` simulates a network failure.
    - `?mock=empty` returns empty collections.
    - `?user=admin` or `?user=learner` switches the mock user (consumed by layout and later guards).
    - Parameters can target one resource (for example `?mock=http:500&on=health`). Exact syntax is finalized in the implementation ticket.
16. **Dev indicator.** When mocking is on, a small unobtrusive badge shows "Mock data" (and the active simulated condition) so nobody mistakes mock mode for the real API.
16a. **Mocks are development-only.** The worker starts only when `import.meta.env.DEV` is true and `VITE_USE_MOCKS` is `true`. The mock bootstrap is loaded through a dynamic import behind that check so it is tree-shaken from production bundles. A production build with `VITE_USE_MOCKS=true` fails the build (or, at minimum, ignores the flag and logs a warning); it never starts the worker. Tests: env-flag matrix (dev/prod by flag on/off), and a check that the production bundle contains no mock worker or fixtures.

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
    - Every mock handler response validates against its contract schema.
    - A 204 succeeds only with the `noContent` marker.
    - Env-flag tests for the mock bootstrap (development only).

## Out of scope

- Resource schemas, hooks, and handlers beyond health and `me` (each feature ticket adds its own).
- Login, logout, and guard behavior (Session and Route Guards ticket).
- Real API verification (later, when the backend exists). Contract alignment is not deferred: schemas come from `packages/contracts` from the start.
- Retry and offline queueing.

## Conventions

- Zod schemas are the single type source; named exports; no `any`.
- Components import hooks, never the client or `fetch` (lint-enforced).
- Mock mode starts signed in as a learner by default; `?user=admin` switches to the admin.
- Mock data lives only under `src/mocks/fixtures/` (and the contract package's fixtures); handlers contain behaviour only.

## Acceptance criteria

- With mocks on, Home shows the status card with data from the mock health handler; each simulated condition produces the matching card state and nothing crashes.
- With mocks off against a running API, the same code path works with no component changes (every API-consuming ticket's final review uses the real local API).
- A production build never starts the mock worker, with the flag on or off.
- No component imports `fetch` or the client directly, enforced by an ESLint restricted-imports rule scoped to component and page folders (added as an override in `apps/web`).
- All error codes in the design doc plus the two client-only codes are handled and tested.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: mock state resets on reload; mock mode starts signed in as a learner (revisit with a sign-in shortcut in the auth spec); direct fetch in components is blocked by lint.
