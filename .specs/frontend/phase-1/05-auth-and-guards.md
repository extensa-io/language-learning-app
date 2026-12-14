# 05 Authentication pages and route guards

Status: ready. Roadmap items: User Authentication Pages, Session and Route Guards. Revised for Phase 1 revision 2: no invites; accounts are created by an admin.

Phase: 1, Accounts and AI access. Detail reference for the Phase 1 auth screens ticket; it starts after the Phase 1 contract PR (`auth.ts`) is merged. Where it differs from that ticket or the contracts, they win.

## Goal

Learners can sign in and sign out; unauthenticated visitors are sent to login; admin navigation and routes are hidden from learners. All against mock data, written so the real API drops in later.

## Depends on

- 01 App shell, 03 Responsive layout (navigation, account menu).
- 04 API client and mocks (`useMe` over the contract `MeResponse`, Result errors, unauthenticated handler hook point).
- The merged Phase 1 contract baseline (`LoginRequest`, `MeResponse`).

## Background

Accounts are created by an admin only; there is no open registration. Sign-in is email plus password. The session is an httpOnly cookie the browser manages, so the frontend never reads or stores tokens. Role checks in the frontend are cosmetic; the server enforces authorization.

## In scope

### Session handling

1. **`useMe`** (from 04) is the single source of truth for who is signed in. Signed out is the `unauthenticated` result, not a separate store.
2. **Auth guard.** A route wrapper that renders a loading state while `useMe` resolves, redirects to `/login` only on an `unauthenticated` result (remembering the requested path), and otherwise renders the layout and outlet. Any other failure (`network_error`, timeout, `invalid_response`, `provider_error`, rate limiting) renders a retryable error state with a "Try again" button: it never redirects to login and never renders protected content.
3. **Admin guard.** A route wrapper for admin routes. A learner who visits an admin URL sees a "not available" page (the not-found treatment), not a redirect to login. Admin navigation items are already hidden by 03.
4. **Unauthenticated handler.** Registers the app-level handler from 04: if any call returns `unauthenticated` while a user was signed in, clear cached queries and redirect to `/login` with a gentle "Please sign in again" message. On logout, account switch or this handler, in-flight queries are cancelled and the cache is cleared in a way that a late response from the previous session cannot repopulate it (for example by cancelling queries before clearing and keying session-scoped data by user id).
5. **Return to where you were.** After login, go back to the originally requested path when it is a safe in-app path; otherwise go to the app's landing route (`/`: Home through Phase 1, replaced by Today in Phase 2). Only relative same-origin paths are accepted.

### Screens

All unauthenticated screens use a minimal layout: centered card, app name, no navigation, theme applied.

6. **`/login`.** Email and password, submit, and a loading state. Validation with react-hook-form and the Zod resolver using the contracts `LoginRequest` schema. Wrong credentials show one generic message that does not reveal whether the email exists. Rate-limited, network, and unexpected errors show their own friendly messages. Already signed in visitors are redirected away. No "forgot password" or "sign up" links, since neither exists.
7. **Sign out.** A "Sign out" item in the account menu (03). It calls logout, clears cached queries, and goes to `/login`. Signing out in one tab is picked up by other tabs on their next request through the unauthenticated handler.

### Mock support

8. **Mock auth endpoints:** login and logout, with stateful behavior (signed in or out is held in the in-memory mock store).
9. **Failure simulation** reuses 04's parameters: wrong credentials and `rate_limited` are reachable on the login form.
10. **Mock sign-in shortcut.** A development-only (see 04 item 16a) "Sign in as learner" and "Sign in as admin" pair on the login screen, shown only when mock mode is on. Not part of production bundles.
11. Mock mode still starts signed in as a learner (04). Signing out then lands on login, where the shortcut is available.

### Tests

12. - Unauthenticated visit to a guarded route redirects to `/login` and returns to the requested path after login; an unsafe return path (for example an absolute URL) is ignored.
    - Login success, wrong credentials (generic message), rate limited, and network error.
    - Login form validation comes from the contract schema.
    - `useMe` network error, timeout and invalid response show a retryable error, not a redirect and not protected content.
    - A late response from the previous session does not repopulate the cache after logout or account switch.
    - Password show/hide toggle works and is keyboard operable.
    - Learner cannot see admin navigation and gets the not-available page on an admin URL; admin can.
    - Sign out clears cached data and redirects.
    - A mid-session `unauthenticated` response redirects to login once.
    - Mock sign-in shortcut renders in mock mode only.

## Out of scope

- Separate frontend password rules or strength meters (validation comes only from the shared contract schema).
- Forgot-password, email verification, open sign-up, social login, and multi-factor auth (not in the product).
- Invites (removed from the product); user creation is on the Admin Users page.
- Profile and settings editing (own ticket).
- Real cookie and Origin-check behavior, verified once the API exists.

## Conventions

- Semantic tokens and design system components only.
- Copy is warm and direct per the design doc: no blame, and nothing that leaks whether an account exists.
- Error text for fields comes from the typed error; nothing server-internal is displayed.
- Accessible forms: labels, error text linked with `aria-describedby`, focus moves to the first error on failed submit, submit buttons show a pending state and are not double-submittable.

## Acceptance criteria

- With a mock signed-out state, every guarded route lands on login, and signing in with the mock learner and admin works.
- No token, cookie value, or password is stored in localStorage, sessionStorage, query cache keys, or logs (checked in tests and by inspection).
- Password field uses the correct `autocomplete` values (`current-password`) so password managers work.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: password rules come from the shared contract schema only; no confirm-password field (show/hide toggle only).
