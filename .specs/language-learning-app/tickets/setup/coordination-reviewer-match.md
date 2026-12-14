# Coordination: reviewer matching and merges outside the handoff flow

- Kind: coordination; tooling change outside the product phase backlog, like the original coordination setup. No ledger claim.
- Approved by: `extensa-io` (coordinator), 2026-12-14, including part B.
- Depends on: coordination tooling 1.1.0 as merged in `phase/0` at `940f818`.
- Allowed code paths: `scripts/coordination/src/`, `scripts/coordination/tests/`, `scripts/coordination/README.md`.
- Allowed metadata paths: this ticket.
- Review: human non-author review required (coordination tooling is a sensitive path).

## Problem

Four Phase 0 merges (P0-003, P0-006, P0-008, P0-009) could not be recorded with the ledger command and needed hand-built ledger commits pushed by the coordinator:

- `reconcile` required the reviewer to be the one named at handoff; in practice whichever teammate is free reviews (P0-006, P0-008).
- `reconcile` only accepts tickets in `ready for review` with an active claim; tickets merged before the handoff was recorded (P0-003) or after the claim was released (P0-009) had no path.

## Scope

A. `reconcile` accepts any confirmed developer other than the author as reviewer (or CodeRabbit with approval evidence on non-sensitive paths). Author, PR, final head, ancestry and reachability checks are unchanged.

B. New coordinator-only `reconcile-external` command for tickets in `pending`, `in progress` or `ready for review`. Git evidence replaces the missing handoff:

- the merge commit is reachable from the fresh integration branch and has exactly two parents, the second being the reviewed head;
- the paths the merge introduced (first parent to merge) are owned by the ticket definition;
- the author is a confirmed developer (the claim owner when a claim exists); the reviewer is a different confirmed developer, or CodeRabbit under the existing automated-approval and sensitive-path rules.

Success marks the ticket merged and clears claim and blocker.

Exclusions: squash or fast-forward merge support, GitHub API verification, ledger config or tool version changes, changes to claims, extensions or releases.

## Decisions

- Tool version stays 1.1.0: the ledger config pins `toolVersion` as a literal, so a bump would invalidate the live ledger without a migration command. The change only adds an operation; existing ledger history still parses.
- `reconcile-external` checks ownership against the ticket definition (which includes approved extensions), because a released ticket has no claim resources.
- Merge diff (first parent to merge commit) is the path set, so a caller cannot hide files by choosing a base.

## Verification

- `pnpm check` in `scripts/coordination`: typecheck, lint, format, 24 tests passed (21 before).
- New real-Git tests: reviewer other than the handoff-named one succeeds; owner, outsider and stale head rejected. External reconcile: non-coordinator, stale status, non-merge commit, wrong head, self-review and non-owner author rejected; in-progress and released tickets reconcile; unowned merged paths rejected.
- New policy tests: external CodeRabbit reconcile allowed on UI paths, rejected without approval, on sensitive paths, with no paths, single-parent or unknown commits.
- Mutation check: restoring the old reviewer-match line makes the new reviewer test fail.

## Review follow-up

PR #23 was merged (`a4b41fc`) with CodeRabbit changes requested and unresolved. All six findings were valid and are fixed in a follow-up PR:

- Major: `reconcile-external` ignored a recorded handoff. It now requires the handoff head (when present) to equal the reviewed head.
- Major: `changedPaths` used rename detection, so `--name-only` hid the source path of a rename. It now passes `--no-renames`, so both sides count for ownership and sensitive-path checks (also fixes handoff and ordinary reconcile). Real-Git regression added.
- Minor: a delayed external request could close a later claim. The operation now carries `expectedClaimId` (current claim ID or `null`).
- Minor: clients without `reconcile-external` cannot parse a ledger containing it. Documented: every developer updates tooling before its first use. Not used yet.
- Minor: CodeRabbit evidence was judged on the net merge diff, which can hide sensitive PR changes. `reconcile-external` now accepts only human review.
- Trivial: ordinary `reconcile` accepted CodeRabbit against a human-named handoff. CodeRabbit is now accepted only when the handoff named it.

Verification: `pnpm check` in `scripts/coordination`, 24 tests. Mutation check: removing `--no-renames` fails the rename regression.
