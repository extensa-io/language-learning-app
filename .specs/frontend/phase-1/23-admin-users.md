# 23 Admin users

Status: ready. Roadmap item: Admin Users Page. Revised for Phase 1 revision 2: users are created directly (no invites); no budgets, spend, paging, sorting, or search.

Phase: 1, Accounts and AI access.

## Goal

Admins manage who can use the app: create accounts, enable or disable them, change roles, and control shared-key access. Admins see accounts only, never learning content.

## Depends on

- 02 Design system (table, dialog, switch), 03 Responsive layout (Admin navigation), 05 Authentication and guards (admin guard).

## Background

Role and authorization are enforced by the server; the frontend hides admin routes and navigation from learners as a convenience only. No admin screen may show another user's articles, answers, exercises, or review history.

## In scope

1. **Route and navigation.** `/admin/users`, behind the admin guard (learners get the not-available page). The Admin navigation item becomes available (admin only).
2. **Users table.** Columns: email, display name, role, status, and shared-key switch. The full list in one request; no paging, sorting, or search. On narrow screens rows become cards with the same fields.
3. **Create user dialog.** **Create user** takes email, display name, role, and a password, validated with the contracts `UserCreate` schema. On success the dialog closes and the list refreshes; the admin passes the password to the person out of band. Errors (duplicate email, validation) appear in the dialog. The password is never kept in the cache or logged.
4. **Enable and disable.** A per-user action that opens a confirmation dialog stating the effect (a disabled user is signed out immediately and cannot sign in). Admins cannot disable themselves (the action is disabled with an explanation), a rule the backend also enforces.
5. **Role change.** A per-user role control (learner or admin) with a confirmation dialog. Admins cannot demote themselves (explained, and backend enforced).
6. **Shared key.** A switch per user that sends the PATCH immediately, with pending state and rollback on error.
7. **Loading and errors.** Skeleton rows; error with retry; `forbidden` shows the not-available page.

### Data

8. **Schemas:** from `packages/contracts` only (per 04): `UserSummary`, `UserCreate`, `UserUpdate`.
9. **Hooks:** `useAdminUsers`, `useCreateUser`, `useUpdateUser`. Mutations invalidate the list.
10. **Mocks:** admins and learners, a disabled user, create success and duplicate email, self-protection cases.

### Tests

11. - Learners cannot reach the page; admins see the table with all fields.
    - Create user validates with the contract schema, sends the right request, and shows the duplicate-email error.
    - Disable and role changes require confirmation and send the right PATCH; self-protection rules; rollback on failure.
    - The shared-key switch sends the right PATCH.
    - Narrow-screen cards.

## Out of scope

- Invites, deleting users, impersonation, password resets, bulk actions, audit log, budgets, usage.
- Viewing any learner's content or progress.

## Acceptance criteria

- With the mock admin, create a user, change role, disable and enable a user, and toggle the shared key, by keyboard, at 320 px and 1440 px.
- Typecheck, lint, and tests pass.
