# 27 States and accessibility audit

Status: ready. Roadmap items: Loading, Empty, and Error States; Accessibility Pass.

Phase: 6, Hardening and demo readiness.

## Goal

Every screen handles loading, empty, and error situations (including rate limiting) consistently, and meets accessibility standards verified by automated checks and a manual keyboard and screen reader pass. No new features.

## Depends on

All feature specs (01 to 25) implemented. This is an audit-and-fix ticket after the screens exist; earlier specs already require their own states, and this one verifies and unifies them.

## In scope

### States audit

1. **Matrix.** A checklist covering every screen and data-driven component: Today, onboarding, placement, review, progress, library, add content, feeds, reader, popover, similar articles, practice, in-context review, learning path, lesson player, settings (all tabs), and each admin page. For each, record whether loading, empty, error, and `rate_limited` states exist and are correct. The matrix lives in the implementation notes.
2. **Shared pieces.** Where screens had their own versions, unify into shared components: a loading skeleton pattern, an empty state (icon, message, action), and an error state with retry. Shared error component maps typed error codes to friendly copy once: `unauthenticated`, `forbidden`, `not_found`, `conflict`, `needs_api_key`, `budget_exceeded`, `provider_error`, `rate_limited`, `network_error`, `invalid_response`, `validation_error`.
3. **Rate limiting.** A `rate_limited` result shows a friendly message, when to try again if the backend says so, and keeps the learner's input. Retry buttons are disabled briefly after a rate limit.
4. **Global error boundary.** The root route error element (01) shows a calm full-page error with a way back to Today and never exposes internals.
5. **Not found and forbidden.** One consistent page used for missing resources and learners visiting admin routes.
6. **Toast rules.** Success and error toasts use the same patterns and duration; error toasts are announced politely; toasts never carry the only copy of critical information.

### Accessibility

7. **Automated checks.** An `axe` check in component tests for each of: Today, onboarding, placement, review, progress, library, add content dialog, reader, practice, exercise player, learning path, lesson player, settings (each tab), and each admin screen, in both themes and in each key state (loading, empty, error). Zero violations at the configured rules; any exceptions are documented with a reason.
8. **Focus management.** On route change focus moves to the page heading (or main) and the document title updates; dialogs trap focus and return it on close; popovers and menus return focus; toasts do not steal focus; skip link works.
9. **Visible focus.** Every interactive element has a visible focus ring in both themes meeting contrast requirements, including custom controls (reader words, tokens, chips, tabs).
10. **Keyboard.** Every flow in the roadmap is operable without a mouse; shortcut keys never fire inside text inputs and are documented in an accessible help where applicable.
11. **Semantics.** Landmarks, heading order, labelled controls, form errors tied to fields, tables with headers, live regions for progress and status changes.
12. **Motion and sensory.** `prefers-reduced-motion` honored everywhere; no information conveyed by color alone (status, verdicts, severity, spend); text contrast verified in both themes; zoom to 200 percent without loss of content.
13. **Manual pass.** One recorded keyboard-only pass and one screen reader pass (VoiceOver on macOS or iOS, and TalkBack on Android where available) over the main journeys: sign in, enroll, placement, review, read and look up a word, practice, lesson, settings, admin invite. Findings and fixes recorded.

### Tests

14. - States tests per screen from the matrix using the simulated conditions from spec 04 (slow, empty, each error code).
    - Axe tests as listed, run inside the normal test suite.
    - Focus management tests for route changes, dialogs, and menus.
    - Shared error component maps every error code to its message.

## Out of scope

- New features, redesigns, or new copy beyond fixing state messages (copy review is spec 28).
- Native app accessibility; non-English interface.
- Formal accessibility certification.

## Decisions and assumptions

- Target: WCAG 2.2 AA.
- Fixes that touch earlier screens are in scope; the matrix prevents silent gaps.

## Acceptance criteria

- The matrix is complete with no missing states; axe tests pass on every listed screen; the manual passes are recorded with fixes made.
- Typecheck, lint, and tests pass.
