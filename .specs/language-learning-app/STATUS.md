# Status

Three developers share one approved dependency-linked ticket backlog per phase, without architectural tracks. Ticket definitions live in `tickets/phase-<n>/`; mutable claims, owners, blockers, and ticket lifecycle state belong exclusively to the approved Git coordination ledger. This file tracks phase completion only. The approved phase plan names one human-confirmed coordinator who owns its report and status row. Phase 0 coordinator: `extensa-io`.

A phase is complete when all required tickets are merged with verified human non-author review, the full check gate passes on `phase/<n>`, all acceptance criteria are verified, its report is written, and a person verifies the phase preview end to end. The next phase starts only after the preceding phase is released to `main` and its dependencies work. Production deployments, migrations, and post-release checks remain human-owned and distinct from phase completion.

Phase 0 is complete and released to `main`. Phase 1 is in closeout: all required tickets are merged and its report is drafted; it becomes complete after the `phase/1` preview is fixed and verified end to end (H3). Later phases remain pending. Claims run through the approved coordination tooling and the private shared ledger. See repository-root `scripts/coordination/README.md` for setup and outstanding human activation checkpoints; `tickets/setup/coordination-bootstrap.md` records setup implementation evidence. Documentation migration is not phase completion.

| Phase | Name | Status | Completed | Report |
|---|---|---|---|---|
| 0 | Foundations and app shell | complete | 2026-12-14 | `.specs/language-learning-app/reports/phase-0-foundations-and-app-shell.md` |
| 1 | Accounts and AI access | in progress | | `.specs/language-learning-app/reports/phase-1-accounts-and-ai-access.md` |
| 2 | Reviews, reading, practice, and lessons | pending | | `.specs/language-learning-app/reports/phase-2-reviews-reading-practice-and-lessons.md` |
| 3 | Hardening and demo readiness | pending | | `.specs/language-learning-app/reports/phase-3-hardening-and-demo-readiness.md` |
