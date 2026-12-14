# Coordination: start the next phase through the ledger command

- Kind: coordination; tooling change outside the product phase backlog, like the original coordination setup. No ledger claim.
- Approved by: `extensa-io` (coordinator), 2026-12-14 (ticket write-up). Build plan: pending approval.
- Depends on: coordination tooling 1.1.0 as merged in `main` at `cd5cc6a`.
- Allowed code paths: `scripts/coordination/src/`, `scripts/coordination/tests/`, `scripts/coordination/README.md`.
- Allowed metadata paths: this ticket.
- Target: PR into `phase/1` (reaches `main` with the Phase 1 release, before the Phase 2 transition).
- Review: human non-author review required (coordination tooling is a sensitive path).

## Problem

The ledger config (`phase`, `integrationBranch`) is fixed when the ledger is created, and every entry must belong to the configured phase. No command can change the config, so moving from Phase 0 to Phase 1 needed a hand-built ledger commit pushed by the coordinator (coordination commit `9103906`). Without a fix, every phase transition repeats that manual step.

## Scope

New coordinator-only `start-phase` operation: `{ command, operationId, actor, phase }`.

Preconditions, all checked against the freshly fetched ledger and product refs:

- the actor is the configured coordinator;
- `phase` equals the current `config.phase + 1`;
- every current entry is `merged`, with no claim, blocker or handoff;
- `phase/<phase>` exists on the product remote, and the current integration head is its ancestor (the finished phase is contained in the new branch).

Effect, as one ledger commit through the existing fetch, validate, commit and normal-push path: `config.phase` and `config.integrationBranch` move to the new phase; entries are cleared (the previous entries stay in Git history of the coordination branch); history is kept and the operation is appended. Idempotent on `operationId` like every other operation.

README: replace "Configuration is immutable through this v1 CLI" with the `start-phase` procedure; the phase-start sequence becomes: create `phase/<n>`, run `start-phase`, run `register`.

Exclusions: changing developers, coordinator or other config fields; skipping phases; tool version or schema version changes (the operation is additive, so existing ledger history still parses); squash or fast-forward merge support.

## Tests

Real temporary Git repositories, like the existing suite:

- success: all entries merged, `phase/<n+1>` contains `phase/<n>`; config updated, entries empty, history kept, operation recorded;
- rejected: non-coordinator actor; skipped phase number; an entry `pending`, `in progress` or `ready for review`; an entry with a blocker; `phase/<n+1>` missing; `phase/<n+1>` not containing the current integration head;
- after success, `register` accepts `P<n+1>-` definitions and rejects `P<n>-` ones;
- replaying the same `operationId` returns the recorded result; reusing it with different input is rejected;
- a concurrent ledger update makes the push retry against the new head and re-evaluate.

## Decisions

- Tool version stays 1.1.0: the config pins `toolVersion` as a literal, so a bump would invalidate the live ledger. Every developer updates their tooling (fetch the branch that contains it) before the coordinator first uses `start-phase`, as with `reconcile-external`.
- Old entries are not archived in the ledger file: the coordination branch's Git history already preserves them, and keeping history events still blocks reuse of old session and claim IDs.

## Verification

Pending.
