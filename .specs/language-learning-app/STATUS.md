# Status

Three developers share one approved dependency-linked ticket backlog per phase, without architectural tracks. Ticket definitions live in `tickets/phase-<n>/`; mutable claims, owners, blockers, and ticket lifecycle state belong exclusively to the approved Git coordination ledger. This file tracks phase completion only. The approved phase plan names one human-confirmed coordinator who owns its report and status row. No owners, reviewers, or coordinators are assigned yet.

A phase is complete when all required tickets are merged with verified human non-author review, the full check gate passes on `phase/<n>`, all acceptance criteria are verified, its report is written, and a person verifies the phase preview end to end. The next phase starts only after the preceding phase is released to `main` and its dependencies work. Production deployments, migrations, and post-release checks remain human-owned and distinct from phase completion.

All phases remain pending; no implementation tickets have been approved or created. Automatic concurrent claiming is disabled until the replacement project instructions and revised skill are shared, and the approved coordination tooling and private shared ledger are operational. See repository-root `scripts/coordination/README.md` for setup and outstanding human activation checkpoints; `tickets/setup/coordination-bootstrap.md` records setup implementation evidence. Documentation migration is not phase completion.

| Phase | Name | Status | Completed | Report |
|---|---|---|---|---|
| 0 | Foundations and app shell | pending H3 (all tickets merged; gate green on `118a392`; report written) | | `.specs/language-learning-app/reports/phase-0-foundations-and-app-shell.md` |
| 1 | Accounts and AI access | pending | | `.specs/language-learning-app/reports/phase-1-accounts-and-ai-access.md` |
| 2 | Placement and reviews | pending | | `.specs/language-learning-app/reports/phase-2-placement-and-reviews.md` |
| 3 | Content library and reader | pending | | `.specs/language-learning-app/reports/phase-3-content-library-and-reader.md` |
| 4 | Exercises and feedback | pending | | `.specs/language-learning-app/reports/phase-4-exercises-and-feedback.md` |
| 5 | Curriculum, lessons, and gamification | pending | | `.specs/language-learning-app/reports/phase-5-curriculum-lessons-and-gamification.md` |
| 6 | Hardening and demo readiness | pending | | `.specs/language-learning-app/reports/phase-6-hardening-and-demo-readiness.md` |
