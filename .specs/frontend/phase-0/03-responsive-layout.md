# 03 Responsive layout

Status: ready. Roadmap item: Responsive Layout.

Phase: 0, Foundations and app shell (refinements).

**Phase 0 is already underway.** The Phase 0 spec and its tickets already scope this area. Treat this document as detailed requirements to reconcile with those tickets, not as new scope; where they differ (for example mock data handling), raise it with the Phase 0 ticket owners instead of silently changing either.

## Goal

The frame every authenticated screen renders inside: bottom tab bar on small screens, left sidebar on large ones, a content container, and an account menu. Navigation is driven by one config so later tickets add destinations without touching layout code.

## Depends on

- 01 App shell (router, test setup).
- 02 Design system (tokens, components, theme toggle).

## In scope

1. **Breakpoints.** Mobile first with Tailwind defaults (`sm` 640, `md` 768, `lg` 1024, `xl` 1280). Layout switches at `lg`:
   - Below `lg` (including tablet widths): bottom tab bar plus a slim top bar.
   - From `lg`: left sidebar, no bottom bar.
2. **Navigation config.** One typed array in a single file. Each item has: id, label, icon (lucide-react), route path (a fixed path, or a function of the active language for language-scoped items, see spec 11), `adminOnly` flag, and an `available` flag. Items with `available: false` are not rendered. Planned destinations: Today, Learn, Library, Settings, Admin. Initially only Today is marked available; later tickets flip their own flag when the screen ships.
3. **Admin visibility.** Admin items render only when the current user's role is `admin`. In Phase 0 there are no users, so no admin items render. From Phase 1 the role comes from `useMe` (spec 04/05). This is cosmetic only; the server enforces authorization.
4. **Bottom tab bar.** Fixed to the bottom, icon plus label, active state, touch targets at least 44 px, safe-area inset padding for notched phones and installed PWAs. Shows the available items only; the admin entry appears for admins.
5. **Sidebar.** App name at the top (from `APP_NAME`), navigation items, and the account menu pinned to the footer. A reserved slot below the app name for the language switcher (renders nothing yet).
6. **Top bar (below `lg`).** App name, the reserved language switcher slot, and the account menu trigger.
7. **Account menu.** Dropdown opened from an avatar or initials button. Contains the theme toggle now. Logout and links to settings are added by their own tickets, so the menu accepts items from config in the same way navigation does. Keyboard accessible with an accessible name.
8. **Content container.** A max-width container with responsive horizontal padding, scrolling the page (not a nested scroll area), reserving space for the bottom bar so content never hides behind it. Offers a "full width" variant for screens that need it (for example the reader may later use its own measure).
9. **Layout route.** A React Router layout route wrapping all app routes using an `Outlet`. The not-found page also renders inside the layout when the user is signed in. Unauthenticated screens (login, invite) will use a separate minimal layout, added by the authentication tickets.
10. **Accessibility.** Landmarks (`header`, `nav` with distinct labels for sidebar and bottom bar, `main`), a skip-to-content link, `aria-current="page"` on the active item, and visible focus rings.
11. **Tests.** matchMedia is stubbed to simulate widths:
    - Below `lg`: bottom bar and top bar render, sidebar does not (checked at a phone width and a tablet width).
    - At `lg` and above: sidebar renders, bottom bar does not.
    - Items with `available: false` are hidden; admin items are hidden for learners and shown for admins.
    - Active route gets `aria-current`.
    - Account menu opens by keyboard and contains the theme toggle.
    - Skip link moves focus to `main`.

## Out of scope

- Language switcher itself (own ticket); only the slot is reserved here.
- Login, invite, and guarded routes.
- Logout, settings link in the account menu (added by their tickets).
- Page transitions and animations beyond the design system's motion tokens.
- Breadcrumbs, notification center, search.

## Conventions

- Layout reads from the navigation config and the current-user query; it never hard-codes destinations.
- Semantic tokens only; no raw colors.
- Named exports; no files outside `apps/web/`.

## Acceptance criteria

- At 320, 375, 768 px the bottom bar is shown; at 1024, 1440 px the sidebar is shown, with no horizontal scrolling at any width.
- Content is never obscured by the bottom bar or a phone's home indicator.
- Flipping one item's `available` flag in config makes it appear in both navigation surfaces with no other code change.
- The admin entry appears only for an admin user (from Phase 1).
- Theme toggle is reachable from the account menu in both layouts.
- Keyboard-only use: skip link, navigation, and account menu are all operable with visible focus.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: bottom bar until `lg` (no tablet sidebar), navigation from a config with placeholder items, account menu holds the theme toggle, language switcher gets a reserved slot only.
