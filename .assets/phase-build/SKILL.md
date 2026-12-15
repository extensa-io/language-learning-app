---
name: phase-build
description: Plan phased projects into dependency-linked tickets, atomically grab the next eligible ticket, then build one approved ticket and hand off its PR. Use for "build the next phase", "build-next-phase", "plan phase", "grab next ticket", "build ticket", "resume ticket", "open ticket", "create PR", "reopen ticket", "merge PR", or "continue development". Supports shared phase backlogs without architectural tracks, contract-first design, ticket/resource reservations, parallel development, verification gates, and human review, merges, and releases. Not for one-off fixes or projects without phase specs.
metadata:
  version: "2.8.0"
---

# Phase build

Develop phase by phase through one approved backlog per phase. Any confirmed team
member may claim an eligible ticket. One build invocation executes exactly one
claimed and approved ticket, then stops at handoff. Never implement later-phase
work or another developer's ticket to unblock yourself.

Project instructions override this skill's defaults for scope, ownership, status,
Git permissions, and gates. This skill is not standing permission to push or open
PRs when the project prohibits them. Report conflicts with active project instructions
and stop affected operations.

## Modes and approval gates

- **Start phase**: verify prerequisites and plan tickets. The approved initial ticket
  graph merges into `main` first; then, when authorized by project policy, create and
  push the absent integration branch from verified remote `main`, so it contains them.
- **Plan phase**: inspect the current phase, propose a ticket dependency graph,
  priorities, resource reservations, review needs, and closeout ownership; STOP
  for approval. After approval, write the ticket graph document and ticket
  definitions only.
- **Grab next / build ticket**: identify the developer/session, verify eligibility,
  acquire an atomic shared claim, propose a build plan, and STOP for approval.
  An explicit ticket request does not bypass claim or dependency checks.
- **Resume**: verify the existing claim and session authority, inspect evidence,
  propose the remaining work, and obtain approval before continuing. Never assume
  a new session can use an old session's claim without an approved handoff.
- **Reconcile merge / release claim**: verify actual review/merge or abandonment
  evidence and use the approved coordination command. Do not build another ticket.
- **Close phase**: the designated coordinator consolidates merged evidence and
  verifies phase completion. This does not authorize unrelated implementation.

Backlog approval, claim authorization, per-ticket implementation approval, human
contract agreement, non-author review, merge, and release are separate gates.
A request to grab a ticket authorizes selection/claiming, not application coding.

## Step 0 — Discover the project and shared coordination

Read the current project's root `AGENTS.md`, applicable local instructions, `.specs/INDEX.md` if present,
active status, design, current phase spec, approved backlog, and coordination
setup documentation. Read the selected ticket in full. Otherwise ask where the
project's phase and coordination records live.

Identify:

- Current phase, scope, dependencies, checks, integration branch, and remote.
- Confirmed developer identity, unique session identity, reviewer requirements,
  and phase coordinator. Ask rather than inventing identities or availability.
- Ticket-definition source, authoritative ledger location, schema/tool version,
  exact approved command invocations,
  and remote privacy/permissions.
- Allowed paths, file/directory and named resources, contract baselines, branch
  conventions, and who may push, create PRs, merge, deploy, and migrate.
- Current Git branch, clean/dirty state, actual integration baseline, and fresh
  remote evidence. Never print credential-bearing remote URLs or secrets.

Each developer works in their own clone with an isolated test database and
coordinated ports. Work in the user's current checkout: never create additional
worktrees, clones, or working folders unless the user asks. Never run two agents in
one working directory. Switch branches in the current checkout only when uncommitted
changes carry over cleanly; never stash, reset, discard, or overwrite unrelated work,
and stop and ask if they would conflict. Carried-over changes are not ticket work:
recorded checks must reflect the committed ticket tree (for example CI on the pushed
head). If unrelated working changes could affect local checks, stop and ask before
running or recording them. Test commands must not drop or mutate
another session's database.

For Parlot, ticket definitions live in `.specs/language-learning-app/tickets/phase-<n>/`.
The mutable authority is `ledger.json` on the private remote `coordination`
branch, not ticket Markdown or GitHub Issues. Verify the project's setup and activation
records before using the ledger.

If the approved tool, initialized shared branch, identities, configuration, or
required race/conflict checks are absent, STOP automatic claiming. Do not create
an ad hoc read/edit/push procedure, local reservation, or alternate database.

## Step 1 — Keep ticket, phase, and release milestones distinct

Ticket definitions own scope, exclusions, priority, dependencies, acceptance,
approved paths/resources, decisions, and implementation evidence. The ledger
alone owns mutable owner/session, lifecycle, blocker, branch/base/head, reviewer,
PR references, and claim/merge state. Local snapshots and dashboards are read-only
views that identify their source revision, never another mutable authority.

Default lifecycle: **pending → in progress → ready for review → merged**.
A successful claim sets `in progress`; work stage can distinguish planning,
coding, and revisions. Blockers are separate, with reason, owner, and next action.

1. **Ready for review**: required checks pass, actual PR exists, evidence records
   its head/base, and required real-API verification is complete. A prepared PR
   description without a created PR is not this milestone.
2. **Merged**: qualifying risk-based approval and actual merge into the integration
   branch are verified. Record reconciliation and release resources atomically.
3. **Phase complete**: all required tickets are merged, phase criteria and full
   integration gate pass, one coordinator-owned report is written, and required
   human preview checks have actual evidence.
4. **Released**: the human releases to `main`; deployment, production migrations,
   and post-release checks are separate actions and evidence.

Respect existing status vocabulary. Never mark unperformed human/live checks done.
Report circular criteria rather than silently waiving them. A following phase
starts only when its preceding release and other prerequisites are verified.

## Step 2 — Start and plan the current phase

For Parlot, a user request to start phase `<n>` authorizes planning, pushing the approved
graph on `phase/<n>-ticket-graph` (branched from `main`) with a PR targeting `main`, and,
once a human has merged that PR, creating and pushing the absent `phase/<n>` integration
ref from the exact freshly fetched remote `main` commit. The tickets thus live on the
default branch from the start of the phase.
Verify prerequisites first. Use the approved product remote and normal push; verify
and record the resulting remote ref. If it already exists, inspect and use it without
resetting, rewriting or directly advancing it. Do not disturb unrelated working changes;
push the verified commit directly without a new working folder. On an ambiguous creation outcome, fetch and reconcile before
proceeding. This exception is initial branch creation only, not permission to push phase
implementation, merge PRs or release. A planning-only request need not create a branch.
Do not ask the human to perform this mechanical step or request another routine approval.

Verify phase prerequisites exist and work. If absent, failing, or unverifiable,
STOP with evidence and the missing handoff's owner/next action. Read future specs
only for boundaries, never to create later-phase implementation work early.

Propose:

1. Required contract design/delivery and minimum scaffold handoff.
2. Cohesive implementation units, each normally one PR. A ticket may span server,
   web, packages, or tooling when that is one coherent review unit.
3. Integration/invariant tests, real-API verification, and human live checkpoints.
4. Shared-file/dependency coordination units where needed.
5. One phase closeout ticket/checkpoint owned by the confirmed coordinator.

Map every scope item and acceptance criterion to a ticket or human checkpoint.
Use stable IDs such as `P0-001`. Do not preassign all tickets when the project uses
self-service claims. Confirm reviewer identities and coordinator roles with humans.
Show priorities, dependencies, contract baseline, and explicit allowed paths and
resources. Determine concurrency from dependencies and non-overlapping reservations.

Reserve manifests and lockfiles together under the project's shared dependency
resource (Parlot: `workspace-dependencies`). Account for contracts, generated files,
shared fixtures, root tooling, CI, ticket metadata, reports, and status files.
Directories conflict with their descendants. Broad ownership is not permission
to edit every file under a package when the ticket grants narrower paths.

Present the graph, coverage mapping, conflicts, review needs, and gates; STOP for
approval before writing ticket definitions. Do not implement from backlog approval.

### Ticket graph document

After the human approves the graph, first record it next to the phase spec in the
phases folder as `phase-<n>-<slug>-tickets.md`, reusing the phase spec's file
slug (Parlot: `.specs/language-learning-app/phases/phase-0-foundations-and-app-shell-tickets.md`).
Do not edit the phase spec itself; it stays the scope authority. Write it in the same
presentation form approved in the conversation, keeping the summary table. The initial
graph merges before `phase/<n>` exists, so its integration branch commit is `pending`;
record the actual `main` commit the branch was created from in the next graph revision
or the phase report, never the graph branch's merge base.

```markdown
# Phase <n> ticket graph

- Phase spec: <path> · Integration branch: `phase/<n>` from `<commit | pending>`
- Approved by: <confirmed human> · Approval evidence: <actual reference> · Revision: <n>

| ID | Kind | Pri | Depends on | Scope | Reserved paths/resources |
|---|---|---|---|---|---|
| **P<n>-001** <title> | contract | 1 | — | <summary> | <paths>, **`<named resource>`** |

## Concurrency
<Which tickets run in parallel after which merges, and why reservations don't overlap.>

## Human checkpoints
<H1…Hn: contract agreement, external setup, preview verification, post-release checks.>

## Coverage
<Every scope item and acceptance criterion mapped to a ticket or checkpoint.>

## Review needs
<Human-required vs. eligible for automated approval, by changed-path rules.>

## Decisions and open questions
<Approved tradeoffs (e.g. dependency ownership) and unresolved spec questions with owners.>
```

The document is planning metadata, not a mutable status authority: no owners,
claims, lifecycle states, blockers, branches, or PR references. Ticket definitions
remain the per-ticket source; keep the table consistent with them. Integrate the initial
graph into `main` together with the ticket definitions, before `phase/<n>` is created;
later revisions integrate into `phase/<n>`. If `phase/<n>` already exists without the
initial graph, still land the graph on `main` first, then open a PR from the merged `main`
commit into `phase/<n>`; humans review and merge it. Never push it to `phase/<n>`
directly. Register only after verifying the definitions are reachable from `phase/<n>`.
Approved backlog or dependency
revisions update this document (bump its revision and record the new approval) in
the same change as the affected ticket definitions. Reserve it in the closeout
ticket's metadata paths so the coordinator can link it from the phase report.

### Ticket definition template

```markdown
# P<n>-<sequence> — <title>

- Phase / spec: <references>
- Kind: contract | implementation | integration | coordination | closeout
- Priority: <approved ordering>
- Ledger entry: <authoritative location and ticket ID; no duplicate mutable state>
- Depends on: <ticket IDs and required merged checkpoints>
- Contract baseline: <pending or verified integration commit + schema/fixture paths>
- Planned branch: <project convention; actual branch/base/head live in ledger>
- Allowed code paths: <explicit normalized repo-relative scopes>
- Allowed metadata paths: <owned ticket evidence and approved exceptions>
- Reserved resources: <files/directories and named exclusive resources>
- Review requirements: <non-author; consumer representation for contracts>
- Closeout: <confirmed phase coordinator reference>

## Scope and exclusions
<One review unit; private planning text stays private.>

## Acceptance and checks
- [ ] <observable criterion, command, and evidence required>
- [ ] <phase criterion or named human checkpoint>

## Approved plan and decisions
<Actual approval evidence, rationale, deviations, installed versions.>

## Verification and handoff
<Command results, changed paths, checked head/base, contract baseline, real API vs
mocks, remaining checks, and next action. Link to current ledger/PR state rather
than copying mutable owner/status fields. No secrets or full user content.>
```

## Step 3 — Claim one eligible ticket atomically

For a grab-next request, use approved backlog priority and break ties by ticket ID.
For a named ticket, evaluate that ticket only. Resume existing authorized work
rather than taking another ticket. Do not take a peer's claim, even if stale.

Eligibility requires:

- Approved current-phase ticket, no active claim, and no blocker.
- Required dependencies actually reviewed/merged, reachable from fresh integration
  refs, incorporated where required, and verified to work.
- All required file/directory and named resources available.
- Confirmed developer/session, the developer's own checkout, and permitted branch/base.

Use only the approved ledger command. For Git coordination, the command must fetch
its exact current remote head, validate the transition and all reservations, commit
with that head as parent, and push normally. The remote rejects non-fast-forward
updates; only a confirmed successful push establishes the shared claim.

On rejection, fetch and re-evaluate the entire operation before retrying. Never
force-push or blindly rebase a claim commit. On uncertain network outcomes, reconcile
the unique operation ID against fresh remote state before proceeding. Updates must
match the current claim/session ID and expected state. File/directory overlap must
include ancestor/descendant scopes; unsupported resource patterns fail closed.

After success, record the claim ID, selected ticket, baseline, and reservations.
Keep the claim until explicit release or verified merge; there are no heartbeats,
polling, stale warnings or automatic expiry. Interrupted work requires explicit handoff. If no ticket is eligible, report reasons and stop, without creating new work.

Present the build plan: dependencies/evidence, baseline, owned paths/resources,
implementation steps, tests, exclusions, unresolved questions, and handoff. STOP
for user approval. Read-only inspection and authorized coordination updates may
precede approval; application code and implementation branch changes may not.
If approval is declined, release through the command with an explicit reason.

## Step 4 — Enforce contract-first design

When interfaces change, propose methods/routes, request/response Zod schemas and
inferred types, error/status pairs, auth/ownership/privacy boundaries, validated
success/failure examples, and applicable pagination, ordering, timestamp, retry,
and idempotency behavior. Include internal HTTP interfaces where applicable.

Obtain author and human non-author consumer agreement; it may be given in the
contract PR review itself, with no separate pre-coding step. Record unresolved
questions as blockers. Implementation approval is not teammate
agreement. Deliver shared exports, valid/invalid boundary tests, validated MSW
fixtures, and an endpoint behavior reference in reserved paths. No API/UI behavior
implementation belongs in a contract ticket except minimum permitted scaffold.

Run checkpoint-applicable checks and record full-gate gaps for explicit human review;
never disable checks or claim phase completion from a partial checkpoint. Push and
create its PR only when authorized, then STOP for human review and a merge request. Affected
implementation waits for that merge, verifies it on integration, and pins the commit.

Amendments need a separate reviewed contract ticket/PR identifying affected consumers.
Pause affected work until incorporation; unaffected eligible tickets may proceed.
Where no interface changes are needed, record consumer agreement on the existing
baseline instead of inventing a contract PR.

## Step 5 — Build, verify, push, and hand off

After approval, create the ticket branch from the verified integration baseline,
using project naming (Parlot example: `phase/0-p0-001-contracts`). Never implement
on `main`, the integration branch, or the coordination branch.

Build only the ticket. Keep its shared claim valid; verify session authority before
resuming after interruptions. A reserved file also covers the test files beside it. If
scope requires other paths/resources, extend your own claim through the ledger command
before editing (no coordinator approval; it fails if another active claim overlaps, in
which case coordinate with that owner), and mention the extension in the ticket evidence.
Do not silently change dependencies, contracts, lockfiles, or peer ticket evidence.

Prove conformance:

- Server inputs and outputs use shared schemas and safe typed failures.
- Client responses and MSW fixtures validate with those same schemas.
- API tests cover agreed statuses, authorization, ownership, and invariants.
- Final API-consuming review includes real-local-API verification where required.

Run ticket checks and the required full gate. Record actual counts, results, failures,
and environment gaps. Use real isolated database tests when mandated; never invent
measurements. Update only owned ticket evidence. Coordinator-owned reports/status
remain reserved for closeout, not incidental edits by each developer.

CodeRabbit is configured through repository-root `.coderabbit.yaml` to review non-draft
PRs to phase branches and the default branch. Read its actual review comments, address
valid findings within ticket ownership, explain rejected suggestions and rerun affected
checks. Qualifying CodeRabbit approval replaces human review for PRs up to high merge risk; sensitive paths and critical-risk changes still need human non-author approval. Never publish private
spec/ledger text in replies; review path exclusions do not make tracked files private.

When coding is done and the full gate passes (or, for a contract checkpoint, applicable
checks pass and full-gate gaps are recorded as permitted above), commit ticket-owned
changes on the ticket branch and STOP without pushing or opening a PR. Report what changed, the check results
and how to test it locally. Push and create/update the PR only when the developer
explicitly asks ("create the PR", "update the PR") and project permissions authorize it.
On that request, first run a local CodeRabbit review of the committed changes:
`coderabbit review --agent --committed --base phase/<n>`. Fix valid findings within ticket
ownership, commit the fixes, rerun the gate on that commit, and report rejected findings with a reason. If the CLI is
unavailable, fails or hits usage limits, say so and continue; never fake a review.
Then push the agent's ticket branch and create/update the PR.
Use code and verified behavior for public PR text, not private specs or ledger data.
Verify actual push/PR outcomes; record failure/blocker if unavailable. Then use the
ledger command to record head/base, reviewer, PR, checks, and `ready for review`.
If ledger update fails, reconcile it before claiming the shared state is current.

Retain ticket and resource claims through review and revisions. Requested revisions
return to `in progress` through the command. Agent review assistance never replaces
risk-based review; agents never self-approve PRs. Qualifying bot approval permits
automatic merge; sensitive cases require final-head human approval and a merge request.

After integration merges, refresh an open branch only when needed: before recording a
review handoff, when GitHub reports a conflict, or when the ticket depends on the merged
work. Do not merge the baseline into a PR already in review just because the phase
branch moved: a new head needs a fresh CodeRabbit assessment and withdraws its approval.
After a needed refresh, rerun the full gate, commit and stop; on the developer's "update
the PR", push and comment `@coderabbitai review`. Do not rebase dirty unrelated work or resolve out-of-ownership conflicts.
Published branch rewrites need the project's explicit authorization and must use
`--force-with-lease`, never unconditional force. A changed head requires fresh review.

STOP at this ticket's handoff. Do not automatically claim the next ticket.

## Step 6 — Reconcile merge, abandonment, and phase closeout

For merge reconciliation, fetch fresh integration refs and verify the actual PR,
risk-based approval of the final head, and merge reachability. The owner (or any
confirmed developer) uses the command to mark `merged`, record evidence, and release
resources atomically. Handle delayed ledger reconciliation explicitly; do not treat
an unverified status string as a dependency handoff.

For abandonment/reassignment, record existing branch/PR/work and reason. Confirm
the old session stopped before human-approved reassignment. Releases return unmerged
tickets to `pending`; remaining work/PRs require a blocker and explicit disposition
or handoff before a new claim. Never free inactive claims automatically.

The designated coordinator reserves closeout resources and writes one phase report
from verified merged-ticket evidence: shipped behavior, deviations/rationale,
decisions, resolved/open questions, dependency versions, actual numbers, and pending
human follow-ups. Complete only the current phase after its full criteria pass.

If article capture is required, load `article-sourcing` and follow its confirmation
gates. Pin the phase, approved output path, and actual phase commit range. Exclude
unrelated/rebased work. If unavailable, record sourcing pending rather than pretending
it ran. Provisional reports must not claim completed phases.

Humans authorize integration merges and own `main`, production release/migrations, and required
live checks where reserved by project policy. End with ticket/phase milestone,
checks, head/base and claim context, record/report paths, blockers, and next action.
Never advance phases automatically.

## Sharing and invocation

The tracked versioned distribution copy is `.assets/phase-build/SKILL.md`, relative
to the project root, not the installed skill directory. It is not automatically
discovered. Humans integrate and share the same reviewed version with every developer.
Do not create duplicate discoverable copies or publish private coordination records.

Install the reviewed skill using the teammate installation instructions below.
All developers must use the same version without conflicting discoverable copies.
Installation does not initialize the ledger or enable automatic claiming.

Examples:

- `/skill:phase-build plan Phase 0 tickets for three developers`
- `/skill:phase-build grab next ticket; developer <confirmed identity>`
- `/skill:phase-build build ticket P0-001; developer <confirmed identity>`
- `/skill:phase-build resume ticket P0-002; developer <confirmed identity>`
- `/skill:phase-build reconcile merge for P0-001`

## Parlot tooling 1.2.0 — operational instructions

Read `scripts/coordination/README.md` in full and its `src/schema.ts` from the
project checkout. Tool availability is not activation. Confirm human initialization,
private remote approval, developer/coordinator identities,
per-developer checkouts and passing real Git race tests first. Hosted branch protection
is optional and must not block claiming; use normal pushes and never delete the ledger branch. Never
execute the human-only remote initialization workflow as an agent.

Install and verify from the project root:

```sh
pnpm --dir scripts/coordination install --frozen-lockfile
pnpm --dir scripts/coordination check
```

Run operations from the isolated **product checkout root**, preserving that cwd:

```sh
./scripts/coordination/node_modules/.bin/tsx scripts/coordination/src/cli.ts inspect /private/transport.json
./scripts/coordination/node_modules/.bin/tsx scripts/coordination/src/cli.ts validate-operation /private/operation.json
./scripts/coordination/node_modules/.bin/tsx scripts/coordination/src/cli.ts run /private/transport.json /private/operation.json
```

Transport JSON is `{coordinationRemote:"coordination-private",productRemote:"origin"}`
with approved local remote names. Never infer privacy from a name. The validated config
lives in the remote ledger. Inspection returns its source revision;
never publish its output or turn it into mutable ticket/Issue state.

### Approved definitions and claims

After graph approval, write the phase ticket graph document and ticket Markdown, then have humans integrate the metadata
into `main` (initial graph, before `phase/<n>` exists) or `phase/<n>` (later revisions),
and verify it is in `phase/<n>`, before registration/implementation claims. The confirmed coordinator
submits a `register` operation with unique operationId, actor and definitions matching
`definitionSchema`: ID, phase, SHA-256 revision of exact integrated source bytes,
sourcePath, specPath, kind, priority, dependsOn, nullable contractBaseline, resources,
actual approvedBy/approvalEvidence, scope, exclusions and acceptance commands. Compute
revision from `git show <fresh-integration-commit>:<sourcePath>`, not mutable local files.
Register dependencies in the same batch or first. If not confirmed coordinator, hand off
registration rather than impersonating one. Leave unconfirmed fields pending; do not
invent IDs or review evidence to pass validation. Active dependencies/contracts need
separate approved amendments, not silent definition replacement.

Generate separate UUIDs for operation, session and claim IDs. `claim-next` JSON contains
command, operationId, actor, session, claimId, topic and actual workingHead from
`git rev-parse HEAD`. For `claim`, replace topic with ticket and permitted branch.
The tool checks source revision, actual checkout HEAD/integration inclusion, dependency
merge reachability, blockers and resources; it does not create a product branch or
verify prerequisites' runtime behavior. Verify those behaviors yourself before coding.

Only `{ok:true}` establishes a claim. On unknown outcomes, stop coding, inspect fresh
history for the operation ID and matching digest, and retry identical JSON only after
access is restored. Never invent a new operation ID to bypass an ambiguous result.
Claim-next selects priority then ticket ID and skips ineligible work. No eligible result
means report blockers and stop. After success, propose the build plan and obtain user
approval separately, retaining the claim while waiting. Then refresh
shared/Git evidence, create the approved ticket branch and implement only owned paths.

### Updates, PR handoff and revisions

Every owner update includes command, new operationId, actor, ticket, current session,
claimId and exact expectedStatus. New sessions cannot reuse old authority without approved
handoff. Updates happen only on workflow events; no heartbeat, polling or expiry exists.

- `blocker`: add nullable blocker `{reason,owner,nextAction}`. Record check/push/PR failure.
- `extend`: add resources with approvedBy set to the owner (self-service) and
  approvalEvidence stating the reason. Extend atomically before editing; it fails when
  another active claim overlaps. Extensions do not amend dependency/contract baselines.
- `status`: after green required gate, actual authorized ticket push and PR creation, add
  status `ready for review` and handoff `{head,base,pr,reviewer,checks,evidence}`. The tool
  verifies fresh base, pushed head, dependency inclusion and changed-path ownership.
  Record real check results, PR existence and qualifying human or CodeRabbit identity;
  nonempty strings are not proof. Retain claims through review.
- Revisions use status `in progress`, handoff null and expectedStatus `ready for review`.
  Refresh integration when needed (see above), rerun the full gate, commit, and stop;
  on the developer's "update the PR", run the local CodeRabbit review, push, update the
  PR and submit a fresh handoff. Published rebase needs explicit authorization and force-with-lease.
  Stop at handoff; never automatically claim another ticket or approve a PR. A ticket in
  review does not block its owner's next claim; only one ticket may be in progress.
  Merge only on an explicit user request after verified human non-author approval.

Reserve explicit manifest/lockfile paths **and** exclusive workspace-dependencies whenever
changing dependencies, including when broad directory scopes contain those files. Resource
grammar is normalized lexical Git paths, no globs/traversal; directory ancestors overlap.
Claims do not replace PR checks or human ownership review. Branch protection is optional.

### Release and reconciliation

`release` adds reason, existingWork boolean and oldSessionStopped true only when confirmed.
It clears claims/resources and returns to pending. Remaining remote branch/head/PR/work
forces a blocker. `handoff` (any confirmed developer, once the team agrees) includes operationId, actor, ticket, expectedStatus
pending, oldSessionStopped true and actual human disposition of remaining work. It clears
the blocker but does not assign a new owner. No active lost-session takeover exists in v1;
stop for human-approved recovery, never impersonate or steal a stale claim.

After a merge with verified human non-author approval, the owner (or any confirmed developer) submits `reconcile` with current
claim/session, expectedStatus `ready for review`, mergeCommit and review
`{reviewer,author,head,pr,reviewedAt,evidence}`. Git verifies reviewed-head ancestry and
merge reachability; review provenance/identity is human-supplied, not authenticated by
Git or GitHub. V1 supports merge commits/fast-forward preserving the reviewed head, not
squash/rebase merges. Never invent ancestry to bypass this limitation. Reconciliation
marks merged and releases resources atomically. Consumers must incorporate the merge
and verify behavior; delayed reconciliation is not permission to bypass eligibility.
If the PR merged before a handoff was recorded, or after the claim was released, the
owner (or any confirmed developer) submits `reconcile-external` instead: ticket,
expectedStatus, expectedClaimId (current claim ID or null), mergeCommit and review. Git
verifies a two-parent merge whose second parent is the reviewed head, reachability, and
path ownership; the reviewer must be a non-author human. Do not stop for the coordinator.
Phase closeout remains coordinator-owned with full gate/report/human preview evidence.

### Same-version teammate installation

Canonical tracked distribution is `.assets/phase-build/SKILL.md`, version 2.8.0.
Humans integrate it with tooling, then teammates replace their installed directory:

```sh
mkdir -p ~/.agents/skills/phase-build
cp .assets/phase-build/SKILL.md ~/.agents/skills/phase-build/SKILL.md
shasum -a 256 .assets/phase-build/SKILL.md ~/.agents/skills/phase-build/SKILL.md
```

Confirm matching hashes/version for everyone, remove conflicting discoverable copies,
and reload/start a new session. Paths to project instructions always resolve from the
current project root, never from the installed skill's parent. Installing the skill does
not activate claiming until the human setup checklist is complete. Private specs/ledger
material never belongs in public PR descriptions.

## Event-driven action routing

Interpret “open next ticket” as claim-next and “open ticket <ID>” as claim. Before
selection, inspect recorded PRs with GitHub and reconcile any externally merged ones
using final-head human review and fresh Git evidence. Do this on invocation, not polling.

Finishing a ticket never pushes or opens a PR by itself. “Create PR” / “update PR” means
run checks, run the local CodeRabbit review and address valid findings, push the owned
branch, create/update the actual PR and synchronize ready-for-review status. “Reopen ticket <ID>” uses the `reopen` operation
with current actor/session/claim and expectedStatus `ready for review`; it clears the
old handoff, sets in progress and retains reservations. Pending released work needs
explicit handoff/new claim; merged work needs a new follow-up ticket.

“Merge PR” authorizes ticket merge execution, not self-approval. Tickets within the CodeRabbit risk limit may also merge automatically after qualifying CodeRabbit approval within their approved workflow.
Use GitHub to verify target phase branch, actual final head, required successful checks,
no requested changes, and approval of that exact head under the risk-based review policy. Stop
if any evidence is missing. Use `gh pr merge <PR> --repo <product-repo> --merge
--match-head-commit <verified-head>` without admin bypass or auto-merge. Never merge
a phase to main or deploy under this permission. Preserve the ticket head ancestry.
After success fetch and reconcile the ledger; if the result is ambiguous inspect the
PR before retrying. If merged already, reconcile only. A failed ledger sync does not
justify repeating the GitHub merge; recover from actual PR/Git facts. Record failure
and next action without inventing successful shared state. No background job is needed.

## Risk-based automatic review and merge

Use `.coderabbit.yaml` and `scripts/coordination/src/review-policy.ts` as matching
changed-path rules. Human review is mandatory for sensitive paths, critical risk,
missing assessment or skipped review. For changes up to high merge risk, verify the
actual CodeRabbit GitHub APPROVED review on the exact current head, successful required
checks, no requested changes and no unresolved major/critical findings. A green review
completion status alone is not approval. Re-verify immediately before merging, in the
same step: CodeRabbit can dismiss its own approval minutes later (for example when a new
head's assessment is stale), and its summary then says "Automatic approval withheld".
If the latest bot review on the head is not APPROVED or the summary says withheld, do
not merge; an approval seen earlier is not evidence. If only the assessment is stale,
comment `@coderabbitai review` and wait for it. If plan features are unavailable, do not fake
assessment or approval: stop for human review.

After recording the actual PR handoff with reviewer `coderabbitai[bot]`, the agent may
execute a head-pinned merge without another human review/request when all automated
conditions hold. Sensitive cases retain human non-author review and explicit merge
request. Fetch and reconcile once the merge succeeds. Bot reconciliation carries
`automatedApproval:{risk,checksPassed:true,blockingFindingsResolved:true,approvalUrl}`
with real GitHub evidence; the CLI rejects sensitive changed paths and missing evidence.
Never call author approve/resolve commands to manufacture approval. No admin bypass,
auto-merge setting or release-to-main permission is granted.
