# Coordination tooling setup

- Kind: coordination; serialized pre-phase prerequisite, not a product-phase ticket.
- Depends on: explicit human assignment and approved implementation plan supplied in the setup request.
- Contract baseline: none; no product interface changed.
- Allowed code paths: `scripts/coordination/`.
- Allowed metadata paths: this ticket, `.assets/phase-build/SKILL.md`, installed phase-build copy, and migration record cleanup.
- Resources: isolated tooling manifests/lockfile and canonical skill under the human-authorized serialized setup exception. No shared ledger claim was created.
- Developer, reviewer and coordinator identities: pending human confirmation.
- Ledger authority: `ledger.json` on the private coordination branch once initialized by a human.

## Approved scope

Implement isolated strict TypeScript/Zod ledger tooling and CLI operations for inspection, registration, claims, heartbeat, blockers/status, reservation extensions, release/handoff and merge reconciliation. Test atomic Git updates and recovery against disposable local remotes with competing clients. Document setup, commands and limitations; update the distribution and installed skill.

Excluded: application scaffolding/features, actual shared remote initialization or pushes, PR creation, merges, deployments and production migrations. Existing unrelated changes were preserved. No phase completion or automatic claiming activation is asserted.

## Delivered

- `scripts/coordination/`: validated boundaries and lifecycle/resource rules, exact-fetched-parent commits with normal pushes, operation-ID recovery, fresh dependency/path evidence, CLI and tests.
- `.assets/phase-build/SKILL.md` and installed copy: workflow and operational instructions. Current distribution version is 2.1.1 following the skill cleanup.
- Durable setup, commands, recovery, human activation requirements and limitations: repository-root `scripts/coordination/README.md`. Do not duplicate those instructions here.

## Dependencies and decisions

Observed Node 22.22.3 and pnpm 12.14.0. Installed versions:

| Dependency | Version |
|---|---|
| zod | 4.6.7 |
| typescript | 6.0.3 |
| typescript-eslint | 8.75.0 |
| eslint | 10.16.0 |
| @eslint/js | 10.0.1 |
| prettier | 3.10.2 |
| vitest | 5.1.2 |
| tsx | 4.23.15 |
| @types/node | 22.20.8 |

Registry metadata and live documentation were checked. TypeScript 7.0.2 exceeded typescript-eslint's declared support range; latest compatible stable 6.0.3 was selected without weakening typed lint. The isolated dependency policy explicitly permits esbuild's installation script. No project-wide compiler settings changed.

Git verifies source hashes, commit ancestry, pushed heads and changed-path ownership. Approval, identity, PR/check/review provenance, privacy and old-session stoppage remain human-supplied evidence. V1 supports ancestry-preserving merge/fast-forward reconciliation, not squash/rebase merges. Hosted enforcement, active lost-session recovery and configuration migration are not implemented; see README limitations.

## Verification evidence

Last full tooling gate, executed during implementation:

- `pnpm --dir scripts/coordination check`: passed.
- `tsc --noEmit`: passed.
- `eslint src tests`: passed; no errors or warnings reported.
- `prettier --check .`: passed.
- `vitest run`: 18/18 tests, 1/1 file passed; reported duration 50.32 seconds.
- `git diff --check`: passed.

Tests cover competing same-head claims, independent rejection/retry, resource conflicts, uncertain acknowledgements, immutable operation IDs, invalid boundaries, stale sessions/states, explicit release/handoff, extensions, dependency eligibility, review ownership/revisions and merge reconciliation using real disposable Git remotes. Product/hosted checks and human review were not performed.

The subsequent skill-only cleanup synchronized distribution/installed version 2.1.1; matching SHA-256: `6784fec095725d519035c7d7d890d44af551f84e526ab3f79f2cb790d3ccd398`. This is historical verification, not a permanent checksum requirement.

## Outstanding handoff

Human non-author review/integration, confirmed identities/configuration, private remote initialization, teammate access/installation and required review/check evidence remain required before explicit activation. Hosted branch protection is optional and does not block concurrent claims. Follow the README activation checklist. No actual shared claim, ticket branch, PR or merge reference exists for this setup session.
