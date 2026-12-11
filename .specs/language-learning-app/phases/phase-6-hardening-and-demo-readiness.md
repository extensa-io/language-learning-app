# Phase 6 Hardening and demo readiness

Goal: The API and platform are production-hardened for the demo and for continued use: rate limits, verified indexes, an audited invariant test map, clean errors and logs, a demo seed, and the hackathon notes in the README. Every screen has complete loading, empty, and error states, meets accessibility and responsive standards, loads fast, and is ready for the ten-minute demo.

Depends on: Phase 5 released to `main` (all features of Phases 1 to 5 live).

Ticket branches: `phase/6-<ticket-id>-<topic>` from `phase/6` (lowercase ticket ID, for example `phase/6-p6-001-contracts`).

## Ticket execution

Three developers share one approved backlog under `tickets/phase-6/`, with IDs such as `P6-001`. Any confirmed developer may claim an eligible ticket; one session implements one claimed ticket after separate build-plan approval. Follow AGENTS.md for the authoritative ledger, atomic ticket/resource claims, allowed paths, shared-file coordination, agent pushes/PR creation, human review/merge, and coordinator-owned phase closeout. There are no architectural ownership tracks or blanket platform-before-experience merge rules.

Map every scope item and acceptance criterion below to a ticket or named human checkpoint. Reserve overlapping paths and named shared resources atomically, including `workspace-dependencies` for manifest/lockfile changes. Required dependencies merge first; independent tickets may proceed concurrently. API consumers use schema-validated MSW fixtures but require the real local API before final review. Ticket progress never substitutes for phase completion. Automatic concurrent claiming stays disabled until the approved coordination tooling and private shared ledger are operational.

## Required handoffs

Review the existing contract baseline with a human non-author consumer reviewer. If amendments are needed, deliver a separate reviewed contract ticket with boundary tests, validated fixtures, and agreed endpoint behavior before affected implementation; otherwise record agreement that no contract changes are needed.

Affected polish tickets depend on any required contract amendment merged into `phase/6`; otherwise record consumer agreement on the existing baseline (`rate_limited` is already in the result enum from Phase 0). Pin the merged baseline in dependent tickets. Request contract amendments through a separate reviewed ticket rather than changing schemas silently in implementation.

## In scope

### Platform capabilities

1. Rate limits per user with typed `rate_limited` results: AI-backed routes 30 requests per minute, ingestion 10 per minute, feed creation 5 per minute; admin routes exempt.
2. Index review: run `explain` on the hot queries (review queue, article list, path, usage report, vector search) against seeded data; add or adjust indexes in `indexes.ts`; record plans and timings in the report.
3. Invariant audit: a table in the report mapping each AGENTS.md invariant to the tests that would fail if it broke; add tests for any invariant without one.
4. Error and logging audit: every route's error paths return only user-safe messages; structured logs carry request id, user id, route, and latency, with redaction verified.
5. `pnpm seed:demo`: idempotent seed of two demo learners against a target database (a Spanish reader-path learner with progress and articles, and a Portuguese beginner with a published curriculum and one completed lesson), using only text written for the project, never copied articles.
6. README additions: a "Hackathon notes" section listing the tools, models, harnesses, and services used, generated from the repository's configuration and dependencies, plus "What went well" and "Lessons learned" subsections whose content the team writes. The agent never copies from `.specs/` into it.
7. Dependency audit with `pnpm audit` and `pip-audit`; fix or document findings.
8. Tests:
    - Rate limits trigger at the configured thresholds and reset.
    - Redaction covers every secret-bearing field introduced in Phases 1 to 5.
    - Demo seed is idempotent and creates no data for any other user.

### Experience capabilities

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

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- Every invariant in AGENTS.md maps to at least one passing test in the report's audit table.
- Hot-query timings and plans are recorded, with no collection scans on the review queue, article list, or usage report.
- The demo seed runs against an isolated preview/test database, and the README Hackathon notes section exists with team-written learnings.
- The reader-path demo gate passes end to end on the phase preview: a learner pastes an article, sees unknown words highlighted, looks up a word and adds it to reviews, reviews that word, and completes an AI-graded exercise with an explanation.
- The demo tour also verifies that a Spanish learner reads a ranked article, a Portuguese beginner completes a gamified lesson, and an admin shows the usage view.
- The phase report is written to `.specs/language-learning-app/reports/phase-6-hardening-and-demo-readiness.md` (contents defined in AGENTS.md).
- All required tickets have verified human non-author review and merge evidence, and a person verifies the complete phase preview end to end.
- `STATUS.md` marks the phase `complete` only after the required evidence is recorded.

## Post-release human verification

These retained production checks happen after the human release and are not prerequisites for marking the phase complete. Verify equivalent behavior on the phase preview before release, record production follow-up ownership, and capture actual post-release evidence separately.

- The demo seed runs against the production database before the demo (human-owned).
- The demo tour runs end to end on the production deploy after release: a Spanish learner reads a ranked article, adds a word, and gets an exercise graded with an explanation; a Portuguese beginner completes a gamified lesson; an admin shows the usage view.
