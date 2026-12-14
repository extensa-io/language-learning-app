# 23 Admin users

Status: ready. Roadmap item: Admin Users Page.

Phase: 1, Accounts and AI access.

## Goal

Admins manage who can use the app: invite people, enable or disable accounts, change roles, and control shared-key access and monthly budgets. Admins see accounts and usage only, never learning content.

## Depends on

- 02 Design system (table, dialog, switch), 03 Responsive layout (Admin navigation), 05 Authentication and guards (admin guard).

## Background

Role and authorization are enforced by the server; the frontend hides admin routes and navigation from learners as a convenience only. No admin screen may show another user's articles, answers, exercises, or review history.

## In scope

1. **Route and navigation.** `/admin/users`, behind the admin guard (learners get the not-available page). Admin navigation item becomes available (admin only), with sub-navigation for Users, Usage (24), and Curriculum (25).
2. **Users table.** Columns: email, display name, role, status, shared-key switch, monthly budget, and this month's spend. Sortable by email and spend; searchable by email or name; paged by cursor with Load more. On narrow screens rows become cards with the same fields.
3. **Invite dialog.** **Invite user** takes an email address (client rule: required, valid email; the backend decides everything else) and creates an invite. On success the dialog shows the invite link **once** with a **Copy** button and a note that it will not be shown again; closing it removes the link from the page. Errors (duplicate email, rate limited) appear in the dialog. The link is never stored in the cache beyond the dialog or logged.
4. **Enable and disable.** A per-user action that opens a confirmation dialog stating the effect (a disabled user is signed out immediately and cannot sign in). The confirm button is labeled with the action. Admins cannot disable themselves (the action is disabled with an explanation), a rule the backend also enforces.
5. **Role change.** A per-user role control (learner or admin) with a confirmation dialog stating that the change takes effect immediately. Admins cannot demote themselves (explained, and backend enforced).
6. **Shared key and budget.** A switch to allow the shared key for the user and a monthly budget input in dollars (client rules: a non-negative number; the backend validates the rest) with explicit **Save**. Changes send the right PATCH, show pending and success states, and roll back on error.
7. **Spend display.** This month's spend as currency, with a small bar relative to the budget when a budget is set, and text that states when the budget is reached; never color alone.
8. **Privacy.** No link or action in this view opens a learner's learning data; the page has none to show.
9. **Loading and errors.** Skeleton rows; error with retry; `rate_limited`, `forbidden`, and `unauthenticated` handled (a `forbidden` response shows the not-available page).

### Data

10. **Schemas (local placeholders):** admin user (id, email, name, role, status, shared key enabled, monthly budget, month spend), list with cursor, invite request and result (link shown once), patch requests.
11. **Hooks:** `useAdminUsers`, `useInviteUser`, `useUpdateUser` (status, role, shared key, budget). Updates invalidate the list.
12. **Mocks:** a list of admins and learners, disabled users, users over budget, invite success and errors, and self-protection cases; the mock invite link works with the invite page from spec 05.

### Tests

13. - Learners cannot reach the page; admins see the table with all fields; sorting, search, paging.
    - Invite shows the link once with Copy, then it is gone; errors in dialog.
    - Disable and role changes require confirmation and send the right PATCH; self-protection rules; rollback on failure.
    - Shared key and budget save correctly with validation; spend bar and text states.
    - No learning data appears anywhere; narrow-screen cards.

## Out of scope

- Deleting users, impersonation, password resets, bulk actions, audit log.
- Viewing any learner's content or progress.
- Usage analytics (24).

## Decisions and assumptions

- Dollar amounts are shown as USD with two decimals.
- Confirmation dialogs for every state-changing account action.
- Self-protection is enforced by the backend; the frontend also disables the actions to avoid dead ends.

## Acceptance criteria

- With the mock admin, invite a user and use the link through the invite flow, change role, disable and enable a user, and set a shared key and budget, by keyboard, at 320 px and 1440 px.
- Typecheck, lint, and tests pass.
