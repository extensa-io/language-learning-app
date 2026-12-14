# 11 Language switcher

Status: ready. Roadmap item: Language Switcher.

Phase: 2, Reviews, reading, practice, and lessons (area A · Review and Today).

## Goal

Learners enrolled in more than one language can choose which one they are working in, from anywhere in the app. The choice drives where language-scoped navigation items point and is remembered between visits.

## Depends on

- 03 Responsive layout (the reserved switcher slot in the sidebar and top bar, and the navigation config).
- 06 Onboarding and Today (enrollments, the Add a language flow).

## In scope

### Active language

1. **Active language state.** A small provider holding the learner's active language code, exposed through a `useActiveLanguage` hook. It is client-only; the backend is not involved.
2. **Persistence.** Stored per device in `localStorage` under one key, validated with Zod on read. A missing, invalid, or no-longer-enrolled value falls back to the most recently active enrollment (the order Today uses), then to the first enrollment. Nothing breaks if storage is unavailable.
3. **Route sync.** Opening any `/learn/:lang/...` route for an enrolled language makes that language active, so deep links and shared links stay consistent with the switcher.
4. **Zero enrollments.** No active language exists; the switcher is not rendered and language-scoped navigation items are hidden (onboarding is shown on Today).

### Switcher control

5. **Placement.** Rendered in the slot reserved by 03: under the app name in the sidebar from `lg`, and in the top bar below `lg`.
6. **One enrollment.** Shown as plain text (name and variant) with no dropdown and no interactive affordance.
7. **Two or more enrollments.** A dropdown (design system dropdown menu) whose trigger shows the active language and whose options list every enrolled language as name and variant, for example "Spanish, Spain". The active option is marked, and an **Add a language** entry at the end goes to Today and opens the add-language choices (06) via a `?add=language` search parameter that Today reads on load.
8. **Below `lg`.** The trigger is compact and truncates long names visually while keeping the full name as its accessible label.
9. **Behavior on switch.** Choosing a language updates the active language, then:
   - on a language-scoped page (for example `/learn/es-ES/progress`), navigates to the same section for the new language (`/learn/fr-FR/progress`) when that section exists;
   - on a non-scoped page (Today, Settings), stays where it is.
   A switch never reloads the page and does not lose unsaved form state outside the language-scoped page being replaced.
10. **Accessibility.** The trigger has an accessible name ("Language: Spanish, Spain"), opens by keyboard, supports arrow-key navigation and type-ahead, returns focus to the trigger on close, and announces the new language politely after a switch. Visible focus rings; touch targets at least 44 px.

### Navigation integration

11. **Navigation config amendment (03).** Navigation items may declare their destination as a function of the active language (for example Learn, Library, Progress). Items are hidden when there is no active language, in addition to the existing `available` and `adminOnly` rules.
12. **Placeholder routes.** No new pages; the switcher works with the language-scoped routes that exist.

### Data

13. **No new endpoints.** Uses `useEnrollments` (06). Mock fixtures already include learners with one, several, and zero enrollments; add a learner with three languages if missing.

### Tests

14. - Zero enrollments render no switcher; one renders plain text with no dropdown; two or more render the dropdown with name and variant.
    - Choosing a language updates the active language and persists it; reload restores it.
    - A stored language the learner is no longer enrolled in falls back correctly; invalid stored values are ignored.
    - Opening `/learn/:lang/...` sets the active language.
    - Switching on a scoped page navigates to the same section for the new language; switching on Today or Settings stays put.
    - Add a language navigates to Today with the add-language choices open.
    - Keyboard operation, accessible name, focus return, and the compact trigger below `lg`.
    - Language-scoped navigation items point at the active language and hide with no active language.

## Out of scope

- Server-side "last active language" syncing across devices.
- Removing or archiving a language (unenrolling).
- Per-language theming or UI language selection (the interface is English only).
- Flags or imagery for languages.

## Conventions

- Language names and variants come from the API; no hard-coded language lists.
- Semantic tokens and design system components only.

## Acceptance criteria

- A mock learner with three languages can switch from the sidebar and from the top bar, stays on the equivalent page, and finds the same language active after reloading.
- A shared deep link to another enrolled language shows that language as active.
- Keyboard-only use works end to end at all breakpoints.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: the switcher sets a persisted per-device active language that drives scoped navigation; it appears as plain text with one enrollment and a dropdown with two or more; it includes Add a language; options show name and variant.
