# AGENTS

This repository holds Parlot, a self-hostable language learning app built by a three-person team for the Evaluate & Learn hackathon 2026, and intended to keep running afterward as a real product. It teaches through spaced repetition and real content: beginners follow a generated curriculum, and intermediate and advanced learners study articles they bring in through RSS feeds, pasted links, or pasted text. AI generates exercises, grades free-text answers, and explains mistakes. Development proceeds phase by phase through one shared backlog of dependency-linked tickets per phase. Any developer may claim an eligible ticket; their agent implements it and creates a pull request, and another developer reviews and merges it.

## How to work in this repo

- Start every session by reading `.specs/INDEX.md` to find the active spec folder, then its `STATUS.md`, `design.md`, the current phase spec, the approved ticket backlog, and the authoritative coordination ledger. Read the selected ticket before proposing implementation.
- Work strictly phase by phase; the current phase spec is the single source of truth for scope. Do not implement later-phase work early, even partially, unless the current spec says so.
- Before starting a phase or ticket, verify everything listed in its `Depends on:` line exists and works. Required handoffs must be merged into the integration branch and included in the working branch. If evidence is missing or checks fail, stop and report.
- When a spec and this file conflict, the spec wins for scope and this file wins for conventions, invariants, collaboration, ownership, and Git permissions. Report contradictions rather than silently inventing an exception.
- Specs live in `.specs/`. Never quote or paraphrase them in commit messages, PR descriptions, code comments, or any public-facing text. Public descriptions derive from code and verified behavior. Do not publish the private coordination ledger through Issues, PR text, or public dashboards.
- Every phase ends with one phase report before the next begins. The report covers what was built, deviations from the spec and why, decisions made during the phase and their rationale, how each open question was resolved, dependency versions installed, and real numbers where they exist (test counts, latency, query timings, index sizes, token counts, cost). When the project is an article series, the report also includes an article capture section: the narrative of the phase, the teaching-moment code with a note on why it matters, and the numbers worth publishing.
- The check gate must pass before a phase is marked complete. Ticket completion, phase completion, and production release are separate milestones.
- `CLAUDE.md` contains exactly `@AGENTS.md` and nothing else; project-wide guidance lives only in this file.

## Conventions

- New projects use TypeScript in strict mode everywhere, with a `tsconfig.json` and the TypeScript toolchain from the start; never default to plain JavaScript. In an existing codebase, follow its established language and toolchain. Where it already uses TypeScript, new code meets the strict bar even if older code does not, but do not change project-wide compiler settings unless the current phase spec says so.
- When a component justifiably uses another language (for example Python for ML training), state the exception, its boundary, and its reason in this file, and hold that language to an equivalent strictness bar.
- No `any`; no non-null assertions where a guard is reasonable.
- Zod at every external boundary (API input, env, model output); Zod schemas are the single type source, with TS types derived via `z.infer`.
- Named exports; no default exports except where the framework requires them.
- Expected failures (validation errors, not found, permission denied) return typed result objects. Exceptional failures throw an `AppError` carrying a user-safe message. Never leak internals to the client.
- Secrets only via environment variables validated by a Zod env schema at startup; never log secrets, tokens, or full message content.
- **MongoDB is the default database.** Use it for any new datastore unless a hard requirement makes it genuinely unsuitable, and state the reason in this file when you choose another. In an existing app, use the existing datastore unless the plan decided otherwise. Development coordination is an explicit exception: its ledger lives in Git for shared compare-and-swap updates and an auditable history without introducing a runtime service or production database access.
- Install current stable dependency versions and check live documentation rather than assuming API shapes. Commit the lockfile, and record the versions chosen in the phase report.

## Testing

- Every phase ships tests for the behavior it adds, and they run inside the check gate.
- Every non-negotiable invariant has at least one test that would fail if the invariant broke. Data isolation tests use at least two owners and assert that neither can reach the other's data.
- Every Zod boundary has tests for valid and invalid input.
- Data-layer tests run against a real MongoDB instance (local or ephemeral), not a mock.
- The check gate runs, at minimum: typecheck, lint, format check, and the test suite. In an existing app, extend its existing gate rather than replacing it.
- Coordination tooling has tests for concurrent claims, overlapping resources, rejected stale updates, safe release/reassignment, and dependency eligibility. Test the remote Git claim race against a real temporary Git repository, not only mocked push responses.

## Git and collaboration

- Never add Claude or AI references to commit messages.
- Within an approved ticket workflow, agents have standing authorization to fetch remote refs, create their own ticket branches, commit their ticket changes, push those branches, and create or update pull requests targeting `phase/<n>`. Agents may push coordination-only updates to the dedicated coordination branch exclusively through the approved ledger command. These permissions do not authorize unrelated work.
- A user request to start phase `<n>` authorizes the agent to plan the phase, push a ticket-graph branch, and open its pull request against `main`; after a human merges it, the agent fetches and verifies `main`, creates the absent `phase/<n>` integration branch from that exact baseline (which therefore contains the ticket definitions), and pushes its initial ref normally. This narrow exception does not authorize advancing or rewriting an existing integration branch. An explicit user request to merge a ticket PR authorizes agent execution only after verifying current checks, final-head approval under the risk-based review policy, and the correct `phase/<n>` target; reconcile the ledger afterward. Qualifying automated merges under the risk-based policy below are also authorized. Otherwise agents must not push directly to `main` or `phase/<n>`, approve or merge pull requests, create coordination branches on the remote, deploy production, or run production migrations. Other pushes require explicit user authorization.
- Coordination updates must never force-push. Rewriting a published ticket branch requires explicit user authorization and, when authorized, uses `--force-with-lease`, never an unconditional force push. Never rewrite another developer's branch.
- **Risk-based PR review.** CodeRabbit may approve PRs up to high merge risk automatically; only critical merge risk and the sensitive paths below block it. Required checks must pass, the exact final head must be reviewed, and major/critical findings must be resolved. Missing/skipped assessment or unavailable approval fails closed. Human non-author review is required for critical-risk changes and authentication/authorization/isolation, secrets/encryption, migrations, spending controls, dependencies, CI/deployment, coordination tooling and review/merge policy. Use changed-path rules plus CodeRabbit risk assessment, never author self-classification. Merge one ticket PR at a time into its phase branch. Within an approved ticket workflow, the agent may merge automatically after qualifying CodeRabbit approval, re-verified on GitHub immediately before merging (an APPROVED review on the exact current head and no newer "Automatic approval withheld" summary; an approval seen earlier is not enough); human-review cases require approval and an explicit merge request. Never approve one's own work, bypass checks/admin rules, merge phases to main or deploy under this permission. Reconcile the ledger after merging.
- At the end of a phase, prepare the release (check gate green, report written, status updated, required human preview evidence recorded) and stop. The user merges into `main`, which triggers production deployment, and runs any required production migrations.

## Team workflow

Three developers share one backlog per phase, without architectural tracks or permanent frontend/backend assignments. Each developer works in their own clone with an isolated test database and coordinated ports. Agents work in the user's current checkout and never create additional worktrees, clones, or working folders unless the user asks; a developer who wants a second concurrent session on one machine sets up that clone. Never run two agents in the same working directory. Switching branches in the current checkout is allowed when uncommitted changes carry over cleanly; never stash, reset, discard, or overwrite unrelated work, and stop and ask if they would conflict. Carried-over changes are not ticket work: recorded checks must reflect the committed ticket tree, and if unrelated working changes could affect local checks, stop and ask before running or recording them.

- **Phases and tickets.** Each phase `<n>` has one phase spec and an approved dependency graph of tickets. Ticket IDs use `P<n>-<sequence>`, for example `P0-001`. An implementation session works on exactly one claimed and approved ticket at a time. A cohesive ticket may span server, web, packages, or tooling when those changes form one reviewable unit.
- **Selection.** Any confirmed team member may ask the `phase-build` skill to grab the next eligible ticket. Eligibility requires an approved ticket, no active claim, no blocker, verified merged dependencies, and available resources. Use the approved backlog priority, breaking ties by ticket ID. If no ticket is eligible, report blockers and stop; do not start a later phase, take a peer's ticket, or implement missing prerequisites yourself.
- **Claims before implementation.** Selection is tentative until the atomic shared claim succeeds. A claim identifies the developer and unique agent session. The developer's request to grab a ticket authorizes selection and claiming, not coding. After claiming, propose the ticket's build plan and stop for user approval. Retain the claim while awaiting approval; release it explicitly if the plan is declined or the session is abandoned.
- **Ticket-level path ownership.** Each ticket lists explicit allowed code and metadata paths and reserves the files, directories, and named shared resources it needs. No track-based ownership exists. A session needing a change outside those paths stops the affected work and requests an approved scope change and atomic claim extension before editing. A coordinator role does not grant additional implementation ownership.
- **Shared-file coordination.** Overlapping files and directory scopes are serialized through resource claims. Dependency-manifest and lockfile changes reserve the named resource `workspace-dependencies`, including all affected manifests and `pnpm-lock.yaml`. One ticket may own the complete manifest/lockfile change, or the approved graph may assign a separate coordinating ticket; dependent work waits for the integrated pair. Contracts, shared fixtures, root tooling, CI, and phase closeout files have explicit reservations when affected. Metadata-only checkpoints require applicable checks and risk-based review; they do not waive the final full gate.
- **Branches.** On a user request to start phase `<n>`, the agent verifies phase prerequisites and plans the ticket graph. The approved initial graph and ticket definitions go on `phase/<n>-ticket-graph`, branched from `main`, with a pull request targeting `main`, so every developer sees the backlog on the default branch. After a human merges it, the agent fetches the approved product remote and creates and pushes the absent `phase/<n>` from the verified remote `main` commit. Later approved backlog revisions target `phase/<n>`. If the phase branch already exists, verify and use it without resetting, rewriting or directly advancing it. Do not disturb unrelated working changes; create the remote ref with a direct push of the verified commit rather than a new working folder. Record and verify the actual remote creation outcome. Ticket branches are created from the current integration baseline and named `phase/<n>-<ticket-id>-<topic>`, with lowercase ticket IDs, for example `phase/0-p0-001-contracts`. Pull requests target `phase/<n>`. Record actual base and head commits.
- **Dependency-based merge order.** Required contract/scaffold and other dependency handoffs merge before their consumers. Otherwise, independent tickets may be built concurrently and merge in readiness order, one at a time. There is no blanket server-before-web ordering. UI work may use merged contract fixtures with MSW while the API is built, but every API-consuming ticket's final review requires the real local API.
- **Integration refresh.** After each merge, other open ticket sessions incorporate the new integration baseline only when needed: before recording a review handoff, when GitHub reports a conflict, or when the ticket depends on the merged work. Do not merge the baseline into a PR already in review just because the integration branch moved; every new head needs a fresh CodeRabbit assessment and withdraws its earlier approval. When a refresh is needed, rerun the full gate, push, and comment `@coderabbitai review` so the new head is assessed. Rebase only clean ticket-owned work; if a published branch must be rewritten, obtain the authorization required above. Do not resolve conflicts outside ticket ownership without coordination. Human reviewers verify the final reviewed head and its integration baseline.
- **Review handoff.** Once required checks and evidence are present, the agent pushes its ticket branch, creates or updates its PR, and records the handoff in the ledger. If PR creation or a push fails, record the failure and next action; do not claim that a PR exists. The ticket owner retains the ticket and resource claims through review and revisions.
- **Phase coordinator.** The approved phase plan names one human-confirmed coordinator. Only that coordinator's session consolidates the phase report and updates the phase row in `STATUS.md`, using an explicit closeout resource reservation. Ticket owners supply their own evidence. There is one report per phase, not one competing report per developer. The coordinator manages approved backlog/dependency revisions but does not manually override active claims or impersonate reviews.
- **Release.** A phase is complete only after its required tickets are merged, all phase acceptance criteria are verified, the full gate passes on `phase/<n>`, the phase report is written, and a person verifies the phase preview end to end. The user merges `phase/<n>` into `main`, then runs `pnpm db:migrate` against production if the phase added indexes. Production deployment and migration evidence remain distinct from phase completion; report circular criteria for clarification rather than silently waiving them.

### Ticket planning and progress

- **Ticket definitions.** Repo-local records live in `.specs/language-learning-app/tickets/phase-<n>/`. They define scope, exclusions, dependencies, priority, allowed paths/resources, acceptance checks, approved plans, decisions, and implementation evidence. Do not maintain mutable claim ownership, lifecycle status, or blocker state in these files in parallel with the ledger; link to the authoritative ledger entry instead. Any generated status view is read-only and identifies its source revision.
- **Plan before execution.** Propose only the current phase's ticket graph, then stop for approval before writing tickets. Map every scope item and acceptance criterion to a ticket or named human checkpoint. Include required contract/scaffold delivery, independently reviewable implementation units, integration checks, and phase closeout. Detect resource conflicts and indicate which tickets can run concurrently. Creating approved ticket metadata does not approve implementation: each ticket's build plan needs separate user approval.
- **Required fields.** Each ticket carries phase/spec, kind (`contract`, `implementation`, `integration`, `coordination`, or `closeout`), scope/exclusions, priority, dependencies, contract baseline commit, allowed code and metadata paths, reserved resources, acceptance checks/commands, decisions, and verification/handoff evidence. The ledger holds its actual owner/session, branch/base/head, reviewer, lifecycle, blocker, and PR/merge references. Team identity, reviewer assignments, and coordinator roles require human confirmation; do not invent them. Owner assignment occurs through the claim operation rather than requiring advance assignment of every ticket.
- **Dependency changes.** The phase coordinator obtains approval for changes to the backlog, dependencies, or shared resource definitions. Changes affecting an active ticket require coordination with its owner and atomic reservation updates. Revalidate eligibility when claiming and before implementation. A ledger entry saying `merged` is not sufficient evidence: verify the actual merge is reachable from the integration branch and incorporated into the working branch.
- **Lifecycle.** Use `pending`, `in progress`, `ready for review`, and `merged`; record blockers separately with reason, owner, and next action. A successful claim sets `in progress`; an optional work-stage field distinguishes planning, coding, and revisions. `Ready for review` means required checks and handoff evidence are present, including an actual PR reference. Requested revisions return the ticket to `in progress` without relinquishing its claim. `Merged` requires verified risk-based review and an actual merge into the integration branch, not passing tests or user plan approval.
- **Abandonment and handoff.** Releasing an unmerged ticket records the reason, branch/PR and existing work, clears its active claim/resources, and returns it to `pending`, with any blocker recorded separately. If work or an open PR remains, mark it blocked for explicit handoff until its disposition is agreed; do not let another agent unknowingly start duplicate work. Reassignment requires confirmation that the old session has stopped and a recorded handoff.
- **Completion.** Ticket progress does not replace the phase ledger in `STATUS.md`. The coordinator marks the phase complete only with verified merged-ticket, check-gate, acceptance, report, and human preview evidence. Never advance phases or mark human/live checks done without evidence.

### Shared coordination ledger

- **One authority.** The authoritative mutable ledger is `ledger.json` on the dedicated remote branch `coordination`. Its schema and operations are versioned with the approved coordination tooling. The branch contains only coordination data and is not merged into the product integration branches. Local snapshots, ticket notes, GitHub Issues, and dashboards are not competing status authorities.
- **Privacy and setup.** The shared remote must be approved for private coordination records; a branch does not make data private on a public repository. If the product remote is public, use a separate private Git coordination repository and document its configured remote. A human initializes the coordination branch and confirms team identities, permissions, and tooling before automatic claims are enabled. Never store secrets or full user content in the ledger.
- **Record contents.** Each entry includes ticket ID, ticket-definition revision, lifecycle status, owner, unique session/claim ID, branch, integration base, head commit when available, claim time, reserved resources, reviewer, PR reference, blocker, and review/merge evidence. Keep an auditable record of claim, release, reassignment, and lifecycle transitions. Record timestamps in UTC. Coordination is event-driven: no polling, heartbeats, expiry timers or stale warnings. Synchronize after claims, PR creation, revisions/reopening, releases and merges.
- **Atomic operations.** All claims, status changes, reopening, releases, and reservation extensions go through the approved ledger command. It fetches the current remote branch, validates the requested operation against that exact head, writes a commit whose parent is that head, and pushes normally. The remote must reject non-fast-forward updates. A successful push is the shared operation's commit point. A local edit or local commit is not a successful claim.
- **Race handling.** If another update wins, fetch the new head and re-evaluate the entire operation against current state before retrying. Never force-push, blindly rebase a claim commit, or start work after an ambiguous or failed update. If a network failure leaves the push outcome unknown, fetch and reconcile the operation's unique ID before retrying or proceeding. Updates must match the current claim/session ID and expected state, so an old session cannot update a reassigned ticket.
- **Resource conflicts.** A claim atomically reserves both the ticket and all its required resources. File and directory reservations conflict when their scopes overlap, including ancestor/descendant directories; named exclusive resources conflict by name. Use normalized repo-relative paths and an explicitly supported resource grammar. Unsupported or ambiguous patterns fail closed. Do not approximate overlap using string equality alone.
- **Claim duration.** Ticket/resource claims remain active through planning, implementation, review, and revisions until an explicit release or verified merge transition. Inactive sessions never automatically lose claims. Explicit release/handoff is required; old session IDs cannot update reassigned tickets.
- **Merge reconciliation.** After a manual or policy-authorized agent-executed merge, the ticket owner or designated coordinator uses the command to record verified non-author review, PR and merge commit, transition to `merged`, and release resources atomically. The merge must be reachable from `phase/<n>`. Dependency checks consult fresh Git evidence as well as the ledger. Handle the interval between merge and ledger update by reconciliation, not duplicate work or bypassing dependencies. Before selecting a ticket, reconcile externally merged PRs with verified review/Git evidence. Reopen review-stage tickets through the ledger while retaining reservations; merged tickets require new follow-up tickets.
- **Enforcement.** The claim tool rejects ineligible tickets and conflicting reservations. PR checks validate ticket identity, changed paths against approved ownership, dependency/contract baselines, and required check results. Human reviewers confirm ownership and coordination evidence; cooperative claims alone do not prevent unauthorized edits. Keep coordination access limited to the team. Hosted branch protection is optional, not a prerequisite for concurrent claims. Use normal pushes only; never force-push or delete the coordination branch. Risk-based approval and authorized merge execution remain required.
- **Unavailable tooling.** Until the approved ledger command and shared branch exist and their race/conflict tests pass, automatic concurrent claiming is disabled. If the shared ledger is unavailable or cannot be validated, stop claim/status operations and report the blocker. Do not substitute local Markdown edits, an ad hoc database, or a read-then-write protocol.

### Contract-first design gate

- When a phase changes an external interface, its required contract ticket proposes methods/routes, request and response schemas, error/status pairs, authentication/authorization and ownership rules, validated success/failure examples, and applicable pagination, ordering, timestamp, retry, and idempotency semantics. Its author and a human non-author reviewer representing the consumer agree on behavior before schema coding; record agreement and unresolved questions. User plan approval does not impersonate teammate review. If no contract changes are needed, record consumer agreement on the existing baseline rather than inventing a contract PR.
- After design agreement and implementation-plan approval, the contract ticket delivers exported Zod schemas and inferred types in `packages/contracts`, valid/invalid boundary tests, schema-validated fixtures reusable by MSW, and an endpoint behavior reference. This ticket contains no API/UI behavior implementation, except the minimum Phase 0 workspace scaffold needed to run checks. Run all checkpoint-applicable checks and document any unavailable full-gate checks for explicit reviewer approval; never disable checks or claim phase completion from a partial gate.
- Affected API and UI behavior implementation waits for non-author review and the contract PR merge into `phase/<n>`. Pin its commit in dependent tickets. Internal lemmatizer HTTP contracts also belong in this reviewed handoff; Python boundaries retain pydantic validation. Unaffected independent tickets may proceed when their own dependencies and reservations permit.
- A merged contract is the interface baseline. Amendments require a separate contract ticket and reviewed PR, identifying affected consumers and tickets. Pause affected implementation until its merge is incorporated; unaffected approved tickets may continue. Report needed amendments instead of silently changing contracts within an implementation ticket.
- Prove conformance: server inputs and responses use shared schemas, client responses use those same schemas, MSW fixtures validate against them, and API tests cover agreed success/error status behavior and authorization/ownership. A successful mock does not replace real-API verification.

## Stack

- **Language and tooling:** TypeScript (strict) on Node.js current Active LTS, pnpm workspaces, ESLint with `typescript-eslint` strict type-checked rules, Prettier, Vitest.
- **Web app:** Vite, React, React Router, TanStack Query, Tailwind CSS, shadcn/ui on Radix primitives, lucide-react, react-hook-form with the Zod resolver, `vite-plugin-pwa`, fonts Inter and Literata self-hosted via Fontsource. Component tests use Testing Library and MSW.
- **API:** Fastify, served locally with `listen` and on Vercel through a thin function adapter in `api/index.ts`. `@fastify/cookie`, `@fastify/rate-limit`, `jose` for session tokens, `@node-rs/argon2` for password hashing, `rss-parser`, `@mozilla/readability` with `linkedom` for article extraction.
- **Data:** MongoDB Atlas (dedicated M10, AWS us-east-1) through the official `mongodb` Node.js driver, `mongodb-client-encryption` for explicit client-side field level encryption, Atlas Vector Search. Local development and tests use the `mongodb/mongodb-atlas-local` Docker image for supported database/search features. Verify its exact version supports Automated Embedding before using it for those tests; otherwise use an isolated Atlas test database for automated-embedding integration tests. Never replace real search/isolation tests with mocks.
- **Learning engine:** `ts-fsrs` for spaced-repetition scheduling.
- **AI:** Vercel AI SDK with the Amazon Bedrock provider (shared app key) and the OpenAI and Anthropic providers (bring-your-own-key). Atlas Automated Embedding with `voyage-4` on article text; no application embedding API calls or Atlas embedding API key.
- **Lemmatizer:** Python 3.12, spaCy with the small trained pipelines for French, Spanish, Italian, and Portuguese, FastAPI, pydantic, managed with uv. The lexicon build script also uses `wordfreq`.
- **Hosting:** Vercel Pro, region `iad1`, Vercel Cron. CI on GitHub Actions running the check gate.

## Repo layout

```
api/                     Vercel function entrypoints only (thin adapters)
  index.ts               Fastify adapter for all /api routes except the lemmatizer
  lemmatize.py           Imports the lemmatizer app from services/lemmatizer
apps/
  server/                Fastify app factory, routes, plugins, server-only libs
  web/                   React PWA
packages/
  contracts/             Zod API schemas, shared by server and web; result types
  db/                    Mongo client, document schemas, repositories, index definitions
  engine/                Pure logic: FSRS wrapper, frontier, scoring, gamification
  ai/                    Model gateway, providers, model config, pricing, prompts, validators
services/
  lemmatizer/            Python lemmatizer package and its tests
scripts/                 Seed, migrate, lexicon, and approved coordination tooling
data/lexicon/            Generated lexicon files (gitignored)
docker-compose.yml       Local atlas-local instance
vercel.json              Rewrites, functions, region, crons
```

## Data model

MongoDB, database name from `MONGODB_DB`. Document schemas live in `packages/db/src/schemas/` as Zod schemas, one file per collection; API request and response schemas live in `packages/contracts/src/`. Index definitions live in `packages/db/src/indexes.ts` and are applied by `pnpm db:migrate`, never at request time.

User-owned collections (every document carries `userId`): `apiKeys`, `enrollments`, `learnerItems`, `feeds`, `articles`, `exercises`, `lessonProgress`, and the time-series collections `reviews` and `usage` (with `userId` in the meta field). Account collections: `users`, `invites`. Shared collections (no `userId`, no personal data): `languages`, `lexemes`, `articleAnalyses`, `curricula`, `grammarPoints`, `lessons`. Encryption key vault: `encryption.__keyVault`. Field-level detail is in `design.md`.

## Non-negotiable invariants

1. **Data isolation.** Every query touching user-owned data filters by `userId` at the repository layer, taking the id from the verified session, never from request input. No route or search returns another user's data. Vector search on articles applies `userId` and `language` as a pre-filter inside `$vectorSearch`, never as a later `$match`.
2. **Server-side authorization.** Role (`admin` or `learner`) is resolved server-side and carried in the session token, together with the user's `tokenVersion`. The client never supplies its own role. Admin routes check the role on the server for every request.
3. **Secrets discipline.** Secrets reach the app only through environment variables validated by a Zod env schema at startup. Never log secrets, tokens, API keys, passwords, or full user content (article text, answers) in production paths.
4. **Boundary validation.** Every external input (request bodies, query params, RSS and HTML content, lemmatizer responses, model responses, search results) is parsed with Zod before use. Atlas-managed embedding vectors are internal to Atlas and are not an application response boundary.
5. **Admins see accounts and usage, never learning content.** Admin endpoints expose user accounts and usage metadata only. No admin route returns another user's articles, answers, exercises, or review history.
6. **Single path to models.** The model gateway in `packages/ai` is the only code that directly calls a model API. Every direct call records a usage event. Atlas Automated Embedding is an explicit exception: repository-layer search/index operations let Atlas generate document/query embeddings with `voyage-4`. Atlas bills this separately; do not fabricate per-user token counts or gateway usage events. Shared Bedrock budgets do not include Atlas embedding charges. The shared Bedrock key is used only when the user has no key of their own for the task, `sharedKey.enabled` is true, and the month's spend is under budget, all checked server-side before the call.
7. **User API keys stay encrypted.** Bring-your-own keys are encrypted with explicit client-side field level encryption before they are written. Plaintext exists only in memory during a gateway call. The API returns only the provider and the last four characters.
8. **Shared collections hold no personal data.** Documents in shared collections never contain `userId` or user-identifying data. An `articleAnalyses` document is reachable only through an article owned by the requester.
9. **Validated content only.** Generated learner-facing content (exercises, glosses, lessons, curricula) is shown or stored as usable only after it passes its Zod schema, its deterministic checks, and the language variant check.
10. **Immediate revocation.** Disabling a user or changing their role increments `tokenVersion`; every authenticated request compares the token's version with the stored one.
11. **Safe server-side fetching.** Every fetch of a user-supplied URL (links and feeds) goes through the SSRF guard: http and https only, every resolved address (including after redirects) must be public, with size and time limits.
12. **Internal endpoints require secrets.** The lemmatizer rejects requests without `LEMMATIZER_TOKEN`; cron routes reject requests without `CRON_SECRET`.
13. **Deterministic scheduling.** Review scheduling is computed only by the FSRS engine. No model output sets due dates or ratings directly; model grading verdicts map to ratings through the fixed table in `packages/engine`.

## Convention exceptions

- **Python lemmatizer and lexicon build.** `services/lemmatizer/` and `scripts/lexicon/` are Python because spaCy and wordfreq have no TypeScript equivalents of comparable quality. The boundary is the HTTP endpoint `POST /api/lemmatize` and the lexicon JSON files in `data/lexicon/`, both validated with Zod on the TypeScript side. The equivalent strictness bar: `mypy --strict`, Ruff for lint and format, pydantic models at every boundary, no `Any`, and pytest tests inside the check gate.
- **Default exports.** Allowed only where a framework requires them: Vercel function entrypoints in `api/` and tool config files (Vite, Tailwind, ESLint, Vitest).
- **Git coordination ledger.** Development ticket claims and lifecycle state live on the private, dedicated Git coordination branch rather than in MongoDB. This is development metadata, not an application datastore. Successful normal pushes serialize updates; the approved command validates transitions and resource conflicts. Product data and application database conventions are unchanged.

## Environment variables

Validated at startup by the env schema in `apps/server/src/env.ts` (and `services/lemmatizer` for its own variables). Names and purpose only; `.env.example` lists them.

| Name | Purpose |
|---|---|
| `MONGODB_URI` | Connection string for the app database |
| `MONGODB_DB` | Database name |
| `MONGODB_URI_TEST` | Connection string used by tests (local atlas-local) |
| `APP_ORIGIN` | Public origin of the app, used for cookies, Origin checks, and invite links |
| `SESSION_SECRET` | Signing key for session tokens |
| `CSFLE_LOCAL_MASTER_KEY` | Base64 96-byte local master key for client-side field level encryption |
| `BEDROCK_API_KEY` | Shared app key for Amazon Bedrock |
| `BEDROCK_REGION` | AWS region for Bedrock calls |
| `LEMMATIZER_URL` | Base URL of the lemmatizer endpoint |
| `LEMMATIZER_TOKEN` | Shared secret between the API and the lemmatizer |
| `CRON_SECRET` | Secret Vercel Cron sends to cron routes |
| `BOOTSTRAP_ADMIN_EMAIL` | Email for the first admin, used by the seed script |
| `LOG_LEVEL` | Log verbosity |

## Commands

- `pnpm install` and `pnpm py:setup` (creates the Python environment with uv and installs the spaCy pipelines).
- `pnpm db:up` and `pnpm db:down`: start or stop the local atlas-local container.
- `pnpm dev`: runs the web app, the API with `listen`, and the lemmatizer with uvicorn, all locally.
- `pnpm check`: the check gate. Runs TypeScript typecheck across the workspace, ESLint, Prettier check, Vitest (with `db:up` required), and the Python checks (Ruff lint, Ruff format check, mypy strict, pytest).
- `pnpm test`: Vitest and pytest only.
- `pnpm db:migrate`: applies index and search index definitions to the database in `MONGODB_URI`.
- `pnpm seed:admin`: creates the bootstrap admin invite and prints its link.
- `pnpm seed:languages`, `pnpm lexicon:build`, `pnpm lexicon:import`: language registry and lexicon data.
- `pnpm seed:demo`: demo learners and content (added in Phase 6).
- The coordination command and its exact invocations are documented only after its implementation and approval. Do not assume this policy means the tooling already exists.

## Collaboration migration

- This workflow becomes active when the replacement `AGENTS.md`, the revised `phase-build` skill, and the phase metadata are integrated and shared with all developers. A proposed copy under `assets/` does not override the active instructions.
- Consolidate each existing A/B spec pair into one phase spec without losing scope, dependencies, or acceptance criteria. Update `.specs/INDEX.md`, the roadmap and locked collaboration decision in `design.md`, and `STATUS.md` to one phase row and one report per phase. Preserve historical evidence and map any existing ticket IDs explicitly; never silently rename an active claim or branch.
- Replace the skill's track ownership, track merge order, track closeout, and blanket push/PR prohibitions with this workflow. Keep phase-planning approval, per-ticket build-plan approval, contract agreement, and human review as separate gates. Use one versioned canonical skill and share that version with every developer.
- Implement coordination tooling as a separately approved setup ticket. Until the ledger is operational, a human explicitly assigns and serializes this setup work; no agent may automatically claim concurrent tickets. Enable automatic claiming only after human initialization, required tooling checks, and shared configuration are verified.
- A build invocation ends after its selected ticket's handoff. It does not automatically claim another ticket, merge its PR, close the phase, or start the next phase. A developer may invoke the skill again for the next eligible ticket.
