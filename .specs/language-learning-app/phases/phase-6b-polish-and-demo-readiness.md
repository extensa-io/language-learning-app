# Phase 6b Polish and demo readiness

Goal: Every screen has complete loading, empty, and error states, meets accessibility and responsive standards, loads fast, and is ready for the ten-minute demo.

Depends on: Phase 5b complete; Phase 6a contracts changes, if any, merged into `phase/6` (the `rate_limited` error code is already in the result enum from Phase 0a).

Track: B (experience). Ticket branches `phase/6b-<ticket-id>-<topic>` from `phase/6`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-6/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. Confirm the existing contract baseline or review any Track A amendment before affected implementation; pin the verified baseline in tickets. Use schema-validated fixtures with MSW. Coordinate root lockfile changes through linked Track A tooling tickets. API-consuming tickets require real-local-API verification before final review. Map all acceptance criteria to tickets or named human checkpoints; ticket progress never substitutes for track completion.

## In scope

1. States audit: loading skeletons, empty states, and error states (including `rate_limited`) on every screen.
2. Accessibility: automated axe checks in component tests for Today, review, placement, library, reader, exercise player, path, lesson player, settings, and admin screens; focus management on dialogs and route changes; visible focus rings.
3. Responsive QA at 320, 375, 768, 1024, and 1440 px widths for every screen, with fixes.
4. Performance: route-level code splitting; production bundle sizes and first-load timings on a mid-range Android device recorded in the report.
5. Copy review against the design.md tone across all screens.
6. PWA install and launch verified on Android; app icon and theme color checked in both themes.
7. Tests:
    - axe checks pass on every screen listed in item 2.
    - `rate_limited` and other error states render on representative screens.

## Out of scope

- New features of any kind.
- Files outside `apps/web/`.

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- The demo tour runs end to end on the production deploy after release: a Spanish learner reads a ranked article, adds a word, and gets an exercise graded with an explanation; a Portuguese beginner completes a gamified lesson; an admin shows the usage view.
- The phase report is written to `.specs/language-learning-app/reports/phase-6b-polish-and-demo-readiness.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.
