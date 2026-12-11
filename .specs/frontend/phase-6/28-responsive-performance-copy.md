# 28 Responsive QA, performance, and copy review

Status: ready. Roadmap items: Responsive QA, Performance, Copy Review.

Phase: 6, Hardening and demo readiness.

## Goal

Every screen looks and works at every supported width, loads quickly on a mid-range phone, and sounds like one consistent, warm voice. No new features.

## Depends on

All feature specs (01 to 25) implemented, and spec 27 for the shared state components.

## In scope

### Responsive QA

1. **Widths.** Check every screen at 320, 375, 768, 1024, and 1440 px, in both themes: no horizontal scrolling, no clipped or overlapping content, readable type, touch targets of at least 44 px, bottom bar and sidebar behavior from spec 03, and the reader readable at 320 px.
2. **Orientation and zoom.** Phone landscape, 200 percent browser zoom, and large system text do not break layouts.
3. **Device pass.** One real phone (Android) and one tablet or large-phone check for the main journeys, with screenshots stored with the implementation notes.
4. **Automation.** Component or Playwright-style checks at the five widths for the layout shell and a few critical pages (Today, review, reader, library) asserting no horizontal overflow.
5. **Fixes** land in the affected screens' components, not in per-page overrides.

### Performance

6. **Code splitting.** Route-level lazy loading for every page, with the reader, chart, exercise player, and admin pages in separate chunks; the initial bundle contains only the shell, auth, and Today.
7. **Budgets.** Record production bundle sizes (initial and per route) and set a size budget enforced in the check gate, set from the measured numbers.
8. **Loading behavior.** Fonts are self-hosted with `font-display` set and only the needed subsets and weights; images and icons are lightweight; the reader renders long articles smoothly (spec 14 numbers re-measured).
9. **Measurements.** First load timings and route changes measured on a throttled mid-range Android profile and on a real device: Largest Contentful Paint, Interaction to Next Paint, and Cumulative Layout Shift for Today, review, library, and reader. Numbers are recorded in the implementation notes; any metric outside target is investigated and fixed or documented.
10. **Data fetching.** No duplicate requests on navigation, sensible stale times, prefetch on hover or focus where it clearly helps (reader word info, article opens), and no queries left running in the background on hidden screens.

### Copy review

11. **Voice.** Review every user-facing string against the design doc's tone: warm, direct, encouraging, never guilt-tripping; explanations like a patient tutor in plain English. Replace jargon (for example "lemma" when "word" works, unless the UI intentionally teaches it).
12. **Centralization.** Gather reusable strings (error messages, empty states, mascot lines, confirmation text) in a small set of copy files so tone changes are one edit. No product copy is duplicated across components.
13. **Consistency.** One name for each concept across the app (for example the app-wide word statuses, "Add to my reviews", "Library", "Practice"), a short glossary kept in the implementation notes, and checked by a simple test on the copy files.
14. **Review checklist.** Capitalization, punctuation, and the use of "Parlot" via `APP_NAME` only; no placeholder text; no references to internal terms such as tickets, specs, or backend names.

### Tests

15. - Overflow checks at the five widths for the shell and critical pages.
    - Bundle size budget check in the gate.
    - Copy tests: no banned phrases (guilt-based wording), glossary terms used consistently where testable, `APP_NAME` used instead of a literal name.

## Out of scope

- New features or visual redesign.
- Server performance, caching, or CDN configuration.
- Translating the interface to other languages (a documented non-goal).

## Decisions and assumptions

- Performance targets are set from first measurements against sensible web-vitals guidance rather than guessed in advance; the budget turns the measured result into a regression guard.
- Real-device checks are a recorded human checkpoint; automation catches regressions in between.

## Acceptance criteria

- No screen overflows or breaks at the five widths in either theme; the budgets and measurements are recorded; copy is consistent and centralized.
- Typecheck, lint, and tests pass.
