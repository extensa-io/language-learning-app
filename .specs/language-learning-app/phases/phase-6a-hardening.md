# Phase 6a Hardening

Goal: The API and platform are production-hardened for the demo and for continued use: rate limits, verified indexes, an audited invariant test map, clean errors and logs, a demo seed, and the hackathon notes in the README.

Depends on: Phase 5 released to `main` (all features of Phases 1 to 5 live).

Track: A (platform). Ticket branches `phase/6a-<ticket-id>-<topic>` from `phase/6`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-6/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. Review the existing contract baseline with a consumer reviewer; if changes are necessary, deliver a separate contract amendment ticket with boundary tests, validated fixtures, and agreed behavior reference before affected implementation. Otherwise record agreement that no contract changes are needed. Split hardening work into dependency-linked, non-overlapping owned tickets. Map every acceptance criterion to a ticket or named human checkpoint; ticket progress never substitutes for track completion.

## In scope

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

## Out of scope

- New features of any kind.
- Files under `apps/web/` (Phase 6b).

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- Every invariant in AGENTS.md maps to at least one passing test in the report's audit table.
- Hot-query timings and plans are recorded, with no collection scans on the review queue, article list, or usage report.
- The demo seed runs against the production database before the demo, and the README Hackathon notes section exists with team-written learnings.
- The phase report is written to `.specs/language-learning-app/reports/phase-6a-hardening.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.
