# Git coordination tooling 1.2.0

Isolated development tooling; no application workspace, database or service is created.
Requires Node >=22.13, pnpm and Git. From the repository root:

```sh
pnpm --dir scripts/coordination install --frozen-lockfile
pnpm --dir scripts/coordination check
```

Run the CLI **from your product checkout root**, not the tooling directory:

```sh
pnpm --dir scripts/coordination exec tsx src/cli.ts # usage only; cwd is tooling directory
# Use this form for operations (preserves product checkout cwd):
./scripts/coordination/node_modules/.bin/tsx scripts/coordination/src/cli.ts inspect /private/transport.json
./scripts/coordination/node_modules/.bin/tsx scripts/coordination/src/cli.ts validate-operation /private/operation.json
./scripts/coordination/node_modules/.bin/tsx scripts/coordination/src/cli.ts run /private/transport.json /private/operation.json
```

`run` accepts all mutation commands through one strict JSON operation boundary. It prints
`{ok:true,value:{revision,ticket,operationId}}` only after a confirmed push or reconciliation
of the same operation digest on the freshly fetched ledger. Expected failures print typed
errors and exit 1. `inspect` returns the source revision, ledger;
never treat its output as a second mutable authority. Do not publish this output.

## Human-only setup and activation

This implementation does **not** initialize a shared branch. Agents must not execute the
following remote initialization workflow. A human must:

1. Review/integrate tooling and workflow with a human non-author reviewer. Confirm one
   skill/tool version, one clone per developer, test databases and ports for everyone.
2. Choose a **private** coordination repository. A branch on a public product remote is
   not private. Give only the team access. Use normal pushes; never force-push or delete
   the coordination branch. Hosted branch protection is optional, not an activation
   prerequisite; no paid-plan upgrade is required. Human non-author review and explicit
   authorization for agent-executed merges remain required.
3. Ask the phase-build skill to start the phase; it verifies prerequisites and creates
   the absent integration branch from remote `main` under project authorization.
   Confirm developer IDs, coordinator,
   privacy/activation approvers. These decisions have no
   defaults: examples below use placeholders, not assignments or approved thresholds.
4. Create `/private/config.json` using this shape, replacing every placeholder and number:

```json
{
  "schemaVersion": 1,
  "toolVersion": "1.2.0",
  "phase": 0,
  "integrationBranch": "phase/0",
  "developers": ["CONFIRMED_DEVELOPER", "CONFIRMED_COORDINATOR"],
  "coordinator": "CONFIRMED_COORDINATOR",
  "privateRemoteConfirmedBy": "CONFIRMED_COORDINATOR",
  "activationApprovedBy": "CONFIRMED_COORDINATOR"
}
```

All identity references must be confirmed members. There are no heartbeat intervals,
stale thresholds, polling or automatic expiry.

```sh
./scripts/coordination/node_modules/.bin/tsx scripts/coordination/src/cli.ts prepare-init /private/config.json /private/ledger.json
```

`prepare-init` validates and creates a new local file exclusively; refuses overwrites and
never performs Git operations. Pending/null identities fail validation deliberately.

5. In a **separate empty human-only directory**, initialize an orphan coordination history:

```sh
mkdir /private/coordination-init
cd /private/coordination-init
git init
git checkout --orphan coordination
cp /private/ledger.json ledger.json
git add ledger.json
git commit -m 'Initialize coordination data'
git remote add coordination-private '<approved-private-repository>'
git push coordination-private coordination
```

Only `ledger.json` belongs on this branch. Never merge it into product branches. On a
self-managed bare remote, set `receive.denyNonFastForwards=true` and prevent deletion with
server policy/hooks if available. Hosted protection is optional; normal Git pushes
already reject conflicting non-fast-forward updates.

6. In each product checkout add the approved coordination remote (without exposing
   credential-bearing URLs), and create `/private/transport.json`:

```json
{ "coordinationRemote": "coordination-private", "productRemote": "origin" }
```

The coordination remote's **push URL** is used for both fetch and push so operations read
exactly the authority they update. Product remote's fetch URL supplies integration facts.
Transport JSON stays local/private; logical config and tickets live only in the ledger. 7. Run `inspect`, the full gate, and disposable race tests on each teammate's setup.
Humans confirm all activation checklist items before allowing automatic claims.

Configuration is immutable through this v1 CLI. A new phase/configuration requires an
explicit human-controlled migration with active claims resolved and history preserved;
never reinitialize or replace an existing remote branch using `prepare-init` output.

## Register the approved backlog

The confirmed coordinator registers definitions only **after graph approval** and after
source ticket files are integrated into `phase/<n>`. This requires human-controlled metadata
integration before claiming implementation; a local ticket file is insufficient. Compute
`revision` as SHA-256 of the exact committed Markdown bytes (for example
`git show phase/0:.specs/.../P0-001.md | shasum -a 256`). Revisions must match the freshly
fetched integration source. Keep mutable state out of these Markdown files.

Registration operation example (all approval text must reflect actual human evidence):

```json
{
  "command": "register",
  "operationId": "UNIQUE_REGISTER_ID",
  "actor": "CONFIRMED_COORDINATOR",
  "definitions": [
    {
      "id": "P0-001",
      "phase": 0,
      "revision": "REPLACE_WITH_64_HEX_SHA256",
      "sourcePath": ".specs/language-learning-app/tickets/phase-0/P0-001.md",
      "specPath": ".specs/language-learning-app/phases/phase-0-foundations-and-app-shell.md",
      "kind": "implementation",
      "priority": 1,
      "dependsOn": [],
      "contractBaseline": null,
      "resources": [
        { "kind": "directory", "path": "scripts/example" },
        {
          "kind": "file",
          "path": ".specs/language-learning-app/tickets/phase-0/P0-001.md"
        }
      ],
      "approvedBy": "CONFIRMED_COORDINATOR",
      "approvalEvidence": "ACTUAL_PRIVATE_APPROVAL_REFERENCE",
      "scope": "PRIVATE_APPROVED_SCOPE",
      "exclusions": "PRIVATE_EXCLUSIONS",
      "acceptance": ["ACTUAL_REQUIRED_CHECK"]
    }
  ]
}
```

Register dependent tickets in one batch or after their prerequisites have been registered.
Cycles, missing dependencies, duplicate IDs, wrong phases and active definition replacement
are rejected. Lower priority numbers win, ties use ticket ID. Existing pending definitions
may be revised only when they have no claim, blocker or remaining handoff. Active scope
extension uses `extend`; dependency/contract amendments need separate reviewed tickets.

Resource grammar: `file` exact normalized path; `directory` path and all descendants;
`exclusive` exact named lock. No globs, absolute paths, traversal, trailing slashes, empty
segments, spaces, backslashes or ambiguous patterns. Paths are case-sensitive lexical Git
paths, not filesystem/symlink resolution. Ancestor/descendant directories overlap. Reserve
`workspace-dependencies` **and** all changed manifest/lockfile paths whenever dependencies
change; explicit manifest paths without this named reservation are rejected. Humans must
also reserve it when broad directory scopes include manifests.

## Claims and updates

Generate unique operation, session and claim IDs (for example `crypto.randomUUID()`). Use
one stable operation ID and **identical JSON** for retries. Actor must be a confirmed ID.
The CLI does not infer or authenticate identities from Git author/email.

```json
{
  "command": "claim-next",
  "operationId": "UNIQUE_OPERATION_ID",
  "actor": "CONFIRMED_DEVELOPER",
  "session": "UNIQUE_SESSION_ID",
  "claimId": "UNIQUE_CLAIM_ID",
  "topic": "short-topic",
  "workingHead": "REPLACE_WITH_ACTUAL_40_HEX_CHECKOUT_HEAD"
}
```

Get `workingHead` with `git rev-parse HEAD`. For `claim`, replace `topic` with
`ticket:"P0-001"` and `branch:"phase/0-p0-001-short-topic"`. The tool does not create the
product branch. It verifies the checkout HEAD, current integration inclusion, pinned source
revision, contract baseline, reachable reconciled dependency merges, blockers and all
reservations. A developer may have one ticket **in progress** at a time; tickets in review or
merged do not count. Session and claim IDs are unique across all claims. Active claims are not
eligible.
After claim success **stop for build-plan approval**, retaining the claim.
Before coding, refresh/inspect and verify dependencies work, not only that commits exist.

Every owner update includes:

```json
{
  "command": "blocker",
  "blocker": null,
  "operationId": "NEW_UNIQUE_OPERATION_ID",
  "actor": "CONFIRMED_DEVELOPER",
  "ticket": "P0-001",
  "session": "CURRENT_SESSION_ID",
  "claimId": "CURRENT_CLAIM_ID",
  "expectedStatus": "in progress"
}
```

Add the following fields for other commands (strict boundaries reject missing/extra fields):

| Command              | Additional fields                                                                                                                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `blocker`            | `blocker:null` to clear, or `{reason,owner,nextAction}` with confirmed owner                                                                                                  |
| `status` (review)    | `status:"ready for review"`, `handoff:{head,base,pr,reviewer,checks:[...],evidence}`                                                                                          |
| `status` (revisions) | `status:"in progress"`, `handoff:null`; set expectedStatus to `ready for review`                                                                                              |
| `extend`             | `resources:[...]`, `approvedBy` (any confirmed developer, usually the owner), `approvalEvidence` (reason for the extension)                                                   |
| `release`            | `reason`, `existingWork` boolean, `oldSessionStopped:true`                                                                                                                    |
| `reconcile`          | `mergeCommit`, `review:{reviewer,author,head,pr,reviewedAt,evidence}`                                                                                                         |
| `reconcile-external` | No session/claim fields; `ticket`, `expectedStatus` (`pending`, `in progress` or `ready for review`), `expectedClaimId` (current claim ID or `null`), `mergeCommit`, `review` |

`reviewedAt` is UTC ISO timestamp. PR is a URL. Review readiness verifies pushed ticket
head, exact fresh integration base, dependency inclusion and changed-path ownership;
requires a confirmed non-author reviewer, nonempty check records and evidence, no blocker.
It holds resources through review. Revisions invalidate the old handoff and keep the claim.
A head change needs fresh checks/review. Never claim ready until the actual PR exists.

`extend` appends resources atomically when they overlap no other active claim. The owner
may approve their own extension (`approvedBy` is any confirmed developer, usually the owner),
with `approvalEvidence` stating the reason; the overlap check is what protects other tickets,
and the PR's changed paths show the extension to its reviewer. It records the overlay in the
ledger; the ticket's own evidence should mention it. It does not allow dependency or
contract changes.

**Test files beside a source file.** A file reservation also covers the test files next to
it: `x.ts` covers `x.test.ts` and `x.test.tsx` (likewise `x.tsx`, `x.js`, `x.jsx`, `x.mjs`,
`x.cjs`). This applies to path ownership and to overlap checks, so two tickets cannot hold
the same test file at once. Other test files still need their own reservation or an `extend`.

`release` clears claims/resources, returns to pending and records the full operation in
history. Existing work, recorded head/PR or a remotely present ticket branch forces a
handoff blocker even if `existingWork:false`. Do not assert the old session stopped without
confirmation. Any confirmed developer clears the blocker, after the team agrees on the
existing work, with:

```json
{
  "command": "handoff",
  "operationId": "NEW_UNIQUE_ID",
  "actor": "CONFIRMED_DEVELOPER",
  "ticket": "P0-001",
  "expectedStatus": "pending",
  "oldSessionStopped": true,
  "disposition": "ACTUAL_HUMAN_AGREEMENT_ON_EXISTING_BRANCH_PR_AND_WORK"
}
```

No command steals an active ticket. If its session cannot release, stop for human
recovery; do not impersonate it. Coordination updates happen only on workflow events.

## Merge reconciliation

Any confirmed developer may reconcile using the current session/claim IDs and
`expectedStatus:"ready for review"`. Git verifies the merge is reachable from fresh
integration and the exact reviewed ticket head is an ancestor of that merge. Human evidence
must match the handoff author (claim owner), PR and final head. The reviewer may be any
confirmed developer other than the author, not only the one named at handoff, or CodeRabbit
with approval evidence on non-sensitive paths when the handoff named CodeRabbit. Only
after this succeeds does the
ledger mark merged and atomically release reservations. Delayed reconciliation is normal;
dependents remain ineligible until reconciliation and baseline incorporation.

**Merges outside the handoff flow.** When a ticket was merged before its handoff was
recorded, or after its claim was released, any confirmed developer (usually the owner)
records it with
`reconcile-external` (`ticket`, `expectedStatus`, `expectedClaimId`, `mergeCommit`, `review`;
no session IDs). `expectedClaimId` must equal the current claim ID, or `null` when the
ticket has no claim, so a delayed request cannot close a later claim. Git verifies that
`mergeCommit` is reachable from fresh integration, has exactly two parents, and its second
parent is the reviewed head; when a handoff is recorded, its head must be that same head.
Every path the merge introduced (first parent to merge, rename detection off so both sides
of a rename count) must be owned by the ticket definition. The author must be a confirmed
developer (and the claim owner when a claim exists); the reviewer must be a different
confirmed developer. CodeRabbit approvals are not accepted here, because the merge diff
cannot prove the reviewed PR's policy scope. Success marks the ticket merged and clears its
claim and blocker. Squash and fast-forward merges are rejected by this command.
If a recorded handoff names a different head than the merge, the command refuses: the
newer handoff must be disposed of first. The active owner clears it with `reopen` (or a
`status` revision to `in progress`); for released, blocked work any developer clears it
with `handoff` after confirming the old session stopped. Then retry.

**Client compatibility.** Ledger history stores every operation and is parsed strictly.
After the first `reconcile-external` write, a client without this command cannot read the
ledger at all. Tool 1.2.0 reads ledgers whose config says `toolVersion` 1.1.0 or 1.2.0, so
no ledger migration is needed. Test-file coverage applies to new claims and extensions; the
whole-ledger consistency check keeps the 1.1.0 plain-path rule, so claims that 1.1.0 allowed
(for example one ticket holding `x.ts` and another `x.test.ts`) still load and can be
released. A 1.1.0 client rejects a ledger in which one developer holds
a ticket in review and another in progress, so every developer updates their tooling
(fetch the integration branch that contains 1.2.0) once it merges.

**Coordinator role.** The coordinator registers approved ticket definitions (the backlog
itself) and owns the phase report. Extensions, merge reconciliation and blocker handoffs
do not need the coordinator.

**Git facts vs assertions:** tool verifies commit ancestry, remote ticket head, definition
blob hash, path ownership, configured identity membership and state/resource rules. Humans
supply actual identity, graph/scope approval, PR existence, successful checks, non-author
review provenance and review time, old-session stoppage, privacy and access facts.
The CLI does not query GitHub or cryptographically authenticate these assertions. Check
strings are evidence records, not commands executed by this tool. Hosting checks/human
review must enforce these requirements; this bootstrap is not a hosted PR-check workflow.

V1 reconciliation supports merge commits and fast-forward merges preserving ticket-head
ancestry. **Squash/rebase merges are intentionally rejected**: require a separately approved
reviewed-head mapping implementation before using those merge modes. Never weaken ancestry
checks or invent a merge reference to bypass this limitation.

## Atomicity, recovery and limitations

Each invocation uses a new temporary bare repository and does not touch the product index,
working tree, local branches or existing fetch refs. It fetches the authority into a private
snapshot, validates, constructs a tree containing only ledger.json, creates a commit with
exact fetched head as parent, then performs a normal non-force push. Concurrent pushes from
the same head have one winner. After rejection or uncertain acknowledgement it fetches anew,
checks the operation ID/digest, and re-evaluates the entire request before rebuilding. There
are five bounded attempts. IDs stay in append-only ledger history, allowing recovery after
a lost response/restart; the tool rejects ID reuse with different payloads.

On `unknown`/network failure, **do not code on an unconfirmed claim**. Run fresh `inspect`,
look for the operation ID and identical digest in history; retry identical JSON only once
access works. A missing ID in an unavailable snapshot proves nothing. Never force-push or
rebase a losing coordination commit. Fetch/remote corruption errors fail closed. Git errors
are redacted and credentials are never printed. No remote is changed by inspection.

Ledger maximum read size is 16 MiB; Git subprocess timeout is 60 seconds. History is not
pruned. Archive/migration and claims stuck after a lost session require human-approved future
recovery tooling. Git's fetched product and coordination snapshots are not a distributed
transaction: product refs may advance afterward, so refresh and rerun checks before review.
Checkouts and remote URLs/configuration must be trusted; this is cooperative coordination,
not a sandbox or an adversarial authorization service. Team-only coordination access remains required. Hosted branch protection is optional. Do not place secrets or full user content in operation data.

No shared initialization, deployment, production migration, phase completion or PR creation
is performed by this tool. This isolated gate does not substitute for the future product
workspace gate, hosted PR checks, human non-author approval or end-to-end phase preview.

## Event-driven skill actions

The skill routes open ticket to claim/claim-next, create PR to actual GitHub creation
plus review status, and reopen ticket to `reopen` with current owner/session/claim and
expectedStatus `ready for review`. Reopen has no extra fields; it clears the handoff,
sets in progress and keeps reservations. Pending work needs claim/handoff; merged work
needs a follow-up ticket. The heartbeat command/config fields are no longer accepted.

On an explicit user merge request, the skill verifies final-head human non-author
approval and required checks through GitHub, executes a head-pinned ancestry-preserving
merge without admin bypass, and reconciles the ledger. The CLI itself only verifies
Git facts and records supplied evidence; it does not execute GitHub merges. External
merges are reconciled before next selection/on relevant invocations, never by polling.
After a partial failure recover from actual PR/Git/operation-ID evidence, rather than
recreating a PR or repeating a successful merge. No remote initialization was performed
as part of this workflow change.

## Risk-based CodeRabbit approvals

PRs up to high merge risk can use actual final-head CodeRabbit approval instead of
human approval. `.coderabbit.yaml` enables approval up to the high merge-risk limit and
blocks sensitive paths. Successful checks and resolved major/critical findings are
required. Missing/skipped assessment or unavailable plan features fail closed.

The skill verifies actual GitHub bot approval/check/thread evidence, executes a
head-pinned merge and reconciles it. The CLI does not call GitHub or authenticate
these assertions. Bot review uses reviewer `coderabbitai[bot]` plus
`automatedApproval:{risk,checksPassed:true,blockingFindingsResolved:true,approvalUrl}`.
Reconciliation rejects missing evidence, empty changes and sensitive paths according
to `src/review-policy.ts`. Higher-risk/sensitive PRs retain human non-author approval
and explicit merge authorization. No admin bypass or release-to-main is permitted.
The private tracker configuration and history do not need migration for this additive
review evidence change. CodeRabbit approval is not itself a GitHub merge action;
the skill executes the merge after validating approval.
