# Team development manual

This is the human-facing guide to Parlot's phase/ticket workflow. `AGENTS.md` is
policy; `.assets/phase-build/SKILL.md` is the agent procedure; phase specs define
scope. Commands below are prompts to the agent, not shell commands unless marked.

## Who does what

| Activity | Agent | Human |
|---|---|---|
| Start phase | Verify prerequisites; plan; ticket graph PR to `main`; then create/push absent phase branch from `main` | Request start; merge graph PR |
| Plan backlog | Propose graph, paths/resources and checks | Approve graph |
| Create tickets | Write approved definitions; prepare metadata handoff | Non-author review and integration |
| Register backlog | Confirmed coordinator's agent registers definitions | Confirm coordinator and actual approval |
| Open ticket | Atomically claim, propose build plan | Request ticket; approve its build plan |
| Implement | Code, test, commit locally, stop for local testing | Test locally; resolve decisions outside approved scope |
| Create PR | On "create the PR": local CodeRabbit review and fixes, push ticket branch, create PR | Ask for the PR when satisfied |
| Review | Assist; implement requested revisions | Non-author review and approval |
| Merge | Automatically merge PRs CodeRabbit approves (up to high risk); sync ledger | Review and authorize critical-risk and sensitive-path merges |
| Close ticket | Verify/reconcile human merge; release reservations | Supply actual review/merge evidence |
| Close phase | Coordinator's agent consolidates report and checks | Verify preview end to end |
| Release | Prepare evidence; never deploy/migrate | Merge phase to main; production migration if needed |

Backlog approval, ticket build-plan approval, contract agreement, review and merge are
separate gates. A request to grab a ticket does not authorize coding it yet.

## One-time team setup

**Why this exists:** the agents need a shared place to record who has each ticket.
Without it, two teammates could start the same ticket or edit the same files. We use
Git for that shared record; it is separate from the application code.

### Once for the whole team — project maintainer

1. Use each developer's GitHub username and choose one person to coordinate the
   phase. That person registers the approved backlog and consolidates the phase report;
   everyone can still build any eligible ticket. Reviews must come from someone other
   than the author.
2. The shared ticket record will use the `coordination` branch in
   `https://github.com/extensa-io/language-learning-app-tracker`, separate from the
   public product repository. Confirm the tracker repository is private and give
   teammates access before initializing it.
3. Set up that shared record once, following `scripts/coordination/README.md`.
   This is the technical maintainer step, **not something every teammate repeats**.
   It includes rules preventing agents from merging code without human review and
   event-driven updates after ticket/PR actions. There is no polling, heartbeat or expiry.

The shared record is initialized on the private tracker's `coordination` branch with
GitHub usernames `extensa-io`, `nraboy` and `mikikob-mongodb`; `extensa-io` is coordinator.
There are no registered tickets yet. Confirm teammate access before they claim work.
Branch protection is optional and does not block concurrent claiming; no GitHub upgrade
is needed. Keep the tracker private and let the skill update its ledger through normal
pushes. Never manually force-push or delete the coordination branch.

### Once per teammate

1. Clone the **product** repository (`extensa-io/language-learning-app`) into your own
   directory. Do not clone the tracker: it is added below as a second Git remote of
   this same checkout, and none of its files are checked out. Never run two agents in
   the same working directory. Agents work in your current checkout and never create
   extra worktrees or clones on their own; if you want a second session, create that
   clone yourself with its own test database and ports.
2. From the product checkout root, connect the ledger, install the tooling and the
   skill (requires Node and pnpm; you need access to the private tracker repository):

```sh
git fetch origin
git remote add coordination-private https://github.com/extensa-io/language-learning-app-tracker.git
git fetch coordination-private coordination
mkdir -p ~/.config/parlot
echo '{ "coordinationRemote": "coordination-private", "productRemote": "origin" }' > ~/.config/parlot/transport.json
pnpm --dir scripts/coordination install --frozen-lockfile
pnpm --dir scripts/coordination check
mkdir -p ~/.agents/skills/phase-build
SKILL_REF=origin/phase/1 # active phase branch; origin/main between phases
git show "$SKILL_REF:.assets/phase-build/SKILL.md" > ~/.agents/skills/phase-build/SKILL.md.new \
  && mv ~/.agents/skills/phase-build/SKILL.md.new ~/.agents/skills/phase-build/SKILL.md
```

   While a phase is active, workflow updates land on `phase/<n>` first, so set
   `SKILL_REF` to the active phase branch (`origin/phase/<n>`); between phases, set it
   to `origin/main`. After workflow changes merge, reinstall by running
   `git fetch origin` and then the last three lines again. If `git show` fails, the
   installed skill is left unchanged.

   The transport file holds only remote names, no secrets; Git authenticates with your
   normal GitHub login. If you choose another remote name, put that name in the
   transport file. If your agent loads skills from a different directory, copy the
   skill there instead.
3. Start a new agent session and tell it:

```text
My confirmed developer ID is <your GitHub username>. The coordination remote is
coordination-private and the transport file is ~/.config/parlot/transport.json.
Verify you can read the team's existing coordination record. Do not initialize a
new shared record or change remote branches.
```

   Once it can read the record, use the phase/ticket prompts below normally.

**Daily work does not involve editing ledger JSON, comparing hashes or running
coordination commands yourself. The skill handles those details.**

## 1. Start a phase

Tell the agent:

```text
/skill:phase-build start Phase 0 and plan its tickets
```

The agent reads current policy/specs/status, verifies prerequisites, proposes the
dependency graph and stops for your approval. After the graph merges into `main`
(section 2), it fetches remote main and creates/pushes the absent `phase/0` from that
exact baseline. An existing phase branch is inspected and reused, never overwritten
or directly advanced.

Review scope coverage, ticket sizes, dependencies, contract delivery, path/resource
conflicts, acceptance checks and coordinator-owned closeout. Do not approve a phase
that skips unresolved prerequisites. To plan without creating a branch, ask:

```text
/skill:phase-build plan Phase 0 tickets
```

## 2. Create and register tickets

After agreeing on the graph, tell the agent to write the approved ticket definitions.
They live in `.specs/language-learning-app/tickets/phase-<n>/` and contain scope,
exclusions, dependencies, allowed paths/resources, checks and decisions—not mutable
claim ownership or lifecycle status.

The agent pushes them on `phase/<n>-ticket-graph` from `main` and opens a PR to
`main`, so the backlog is visible on the default branch. Humans review and merge it;
the agent then creates `phase/<n>` from that `main` commit. Later backlog revisions
target `phase/<n>`. Then ask the confirmed
coordinator's agent to register the approved backlog using the coordination tool.
Registration pins exact integrated source hashes. This is required before claims;
local unintegrated Markdown is not enough.

Do not register invented identities or evidence. Creating/registering tickets does
not approve their individual implementation plans.

## 3. Open a ticket

Any confirmed developer can request the next eligible ticket:

```text
/skill:phase-build grab next ticket; developer <your confirmed ID>
```

Or request one specific ticket:

```text
/skill:phase-build build ticket P0-001; developer <your confirmed ID>
```

The agent checks dependencies, integration inclusion, blockers and available resources,
then atomically claims the ticket plus reservations. It reports the selected ticket
and proposes a build plan. **Review and approve that plan before coding starts.**

The agent keeps the claim while awaiting approval without polling or heartbeats.
If no ticket is eligible, it reports why and stops. It must not take a peer's ticket
or build missing prerequisites on its own.

One active ticket per developer/session. The ledger is the authority for current
claims/status; local ticket files, Issues and chat messages are not substitutes.

## 4. Implement and open the PR

After build-plan approval, the agent creates a ticket branch, for example
`phase/0-p0-001-contracts`, from the current integration baseline. It implements only
approved paths/resources, runs required checks, updates ticket evidence and commits
locally, then stops so the developer can test. It pushes nothing until asked. When the
developer says "create the PR", the agent runs `coderabbit review --agent --committed --base phase/<n>`
on the committed changes, fixes valid findings, commits the fixes and reruns checks on
that commit, then pushes its own
branch and creates a PR targeting `phase/<n>`. Revisions work the same way with
"update the PR".

Contract changes require human non-author consumer agreement, which may be given in
the contract PR review (no separate pre-coding step); affected implementation waits
for the reviewed contract merge.

The agent records `ready for review` only when checks/evidence and an actual PR exist,
then stops. It holds reservations through review. Public PR text describes code and
verified behavior, never private specs or ledger contents.

If scope expands, approve the scope/resource change and coordinate it before editing.
If a peer's PR merges, open sessions incorporate the new baseline only when needed: before
recording a review handoff, on a conflict, or when the ticket depends on the merged work.
A PR already in review is not refreshed just because `phase/<n>` moved: every new head
needs a fresh CodeRabbit assessment and loses its approval. Rewriting a published branch needs explicit approval.

## 5. Review and close the ticket

CodeRabbit automatically reviews non-draft PRs targeting `main` or `phase/<n>` and
reviews subsequent pushes. The agent reads its feedback, fixes valid findings and
explains any rejected suggestions. CodeRabbit may approve PRs up to high merge risk; the agent then merges and syncs the ledger after re-checking, immediately before merging, final-head approval, successful checks and resolved major/critical findings.
Its configuration excludes `.specs/**`, ignored assets and lockfiles from review;
these exclusions are not a privacy boundary for files already tracked in a public repo.

Critical-risk or sensitive-path PRs require a human other than the author to review the final head. Everything else uses CodeRabbit approval instead.
If revisions are needed, tell the owning agent:

```text
/skill:phase-build resume ticket P0-001; developer <your confirmed ID>; address the review
```

The agent verifies session authority, returns status to `in progress`, makes approved
revisions, reruns checks and updates the PR/handoff. A new session cannot silently
reuse the old session's claim; use an explicit approved handoff.

Ask the agent to “merge PR <number>” after final-head human non-author approval and
successful checks, or merge manually. The agent executes an explicitly requested merge
and synchronizes the ledger; it never approves its own work. Merge one PR at a time. **Use a merge commit
or fast-forward preserving the reviewed ticket head:** tooling v1 does not support
squash/rebase merge reconciliation.

Then ask the owner or confirmed coordinator's agent:

```text
/skill:phase-build reconcile merge for P0-001
```

Provide actual PR, final-head review and merge evidence. The agent verifies Git
reachability and matching human review evidence, marks the ledger entry `merged` and
releases reservations atomically. Passing checks or opening a PR is not ticket closure.
The invocation ends here; ask separately to grab another ticket.

## 6. Abandon or hand off unfinished work

Ask the owning agent to explicitly release the claim with a reason and any existing
branch/PR/work. Confirm the old session stopped. Remaining work creates a blocker so
another agent cannot unknowingly duplicate it.

The coordinator obtains an explicit human agreement on disposition/handoff and records
it through the tool. Only then can a new session claim the pending ticket with new IDs.
Inactive claims are never automatically freed. If the old session cannot release, stop for
human-approved recovery; v1 has no automatic active-session takeover.

## 7. Close and release the phase

Ask the confirmed coordinator's agent to close the phase. It verifies all required
tickets are merged, runs the full integration gate, consolidates one phase report and
acceptance evidence, and records the required human preview verification. It marks
phase completion only with actual evidence and stops at release preparation.

A human merges `phase/<n>` into main, triggering production deployment, and runs any
required production migration. Record production/post-release evidence separately.
The next phase starts only after its preceding release and other prerequisites work.

## When something fails

- **Unknown claim/push outcome:** do not code or submit a different operation ID. Have
  the agent inspect fresh ledger history and reconcile/retry identical input.
- **Checks fail:** keep the claim, record the blocker and fix only owned work.
- **PR creation/push fails:** do not report ready for review; record failure/next action.
- **Missing dependency or resource conflict:** wait/coordinate; do not bypass the ledger.
- **Stale claim:** contact its owner/coordinator; never steal or clear it automatically.
- **Dirty/shared checkout:** preserve unrelated work; establish isolation before continuing.
- **Changed reviewed head:** rerun checks and obtain fresh human review.

## Where to look

- `AGENTS.md`: authoritative policy and permissions.
- `.specs/INDEX.md`, phase specs and `STATUS.md`: phase scope/completion.
- `.specs/language-learning-app/tickets/phase-<n>/`: approved ticket definitions/evidence.
- `.assets/phase-build/SKILL.md`: agent workflow; install this reviewed copy.
- `scripts/coordination/README.md`: exact CLI/JSON syntax, initialization and recovery.
- Private coordination branch `ledger.json`: authoritative mutable ticket state.

The skill invokes coordination tooling for routine work; teammates should not manually
edit/push ledger JSON. Git facts are tool-verified; actual identities, approval, PR/check
and review provenance are human-supplied and must be checked honestly.

## Direct action prompts

Use “open next ticket”, “open ticket P0-003”, “create PR”, “reopen ticket P0-003”,
“merge PR <number>” or “release ticket P0-003”. The skill performs the authorized action
and updates the ledger. External merges are reconciled on the next relevant invocation,
not by polling. Opening stops for build-plan approval; merged work requires a follow-up
ticket rather than reopening its merged history.

## Which PRs need a human?

PRs up to high merge risk outside sensitive paths can be reviewed by CodeRabbit
and merged by the agent without another approval step. Checks must pass and major/critical
findings must be resolved. The bot must actually approve the final head—not merely finish
a review. Missing risk/approval evidence means stop, not assume safe.

Human non-author approval is required for authentication, authorization/data isolation,
secrets/encryption, database migrations, spending controls, dependencies, CI/deployment,
coordination tooling and review/merge rules, or any higher-risk PR. See `.coderabbit.yaml`
for conservative path exclusions. The agent never bypasses checks or releases to main.
