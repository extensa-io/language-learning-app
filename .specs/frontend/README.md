# Frontend specs

Detail specs for the items in `ROADMAP_FRONTEND.md`, grouped by the project phases in `.specs/language-learning-app/phases/`. Each spec is one file, written to be implemented against mock data first. The numeric prefix is a stable ID; the folder is the phase.

Shared decisions for all frontend specs:

- The web app lives in `apps/web`.
- Mock data comes from MSW, running in the browser dev server and in Vitest from one shared set of handlers. A flag switches the browser to the real API.
- Visual identity, component library, and breakpoints follow `.specs/language-learning-app/design.md`.
- **Schemas come from `packages/contracts` only.** Where a spec says "Schemas (local placeholders)", read it as the list of contract schemas the screen needs from that phase's merged contract PR; never create local copies in `apps/web` (see 04 item 7).
- **Phase 1 revision 2 (hackathon scope):** no invites (admins create users), no usage metering or admin usage page (24 removed), no budgets or `budget_exceeded` states, no user timezones (UTC day boundaries).
- Specs describe frontend behavior only. Backend contracts, the ticket graph, and claims follow the project's collaboration rules and are not restated here.

## Phase 0: Foundations and app shell (refinements)

| # | Spec |
|---|---|
| 01 | [01 App shell](phase-0/01-app-shell.md) |
| 02 | [02 Design system](phase-0/02-design-system.md) |
| 03 | [03 Responsive layout](phase-0/03-responsive-layout.md) |

## Phase 1: Accounts and AI access

| # | Spec |
|---|---|
| 04 | [04 Typed API client and mock data](phase-1/04-api-client-and-mocks.md) |
| 05 | [05 Authentication pages and route guards](phase-1/05-auth-and-guards.md) |
| 09 | [09 Settings: profile and AI access](phase-1/09-settings.md) |
| 23 | [23 Admin users](phase-1/23-admin-users.md) |

## Phase 2: Reviews, reading, practice, and lessons

Former Phases 2 to 5, merged on 2026-12-14. The area letter matches the Phase 2 spec; `nraboy` takes the web tickets in every area.

| # | Area | Spec |
|---|---|---|
| 06 | A | [06 Language onboarding and Today page](phase-2/06-onboarding-and-today.md) |
| 07 | A | [07 Placement test](phase-2/07-placement-test.md) |
| 08 | A | [08 Daily review session](phase-2/08-review-session.md) |
| 10 | A | [10 Learner progress page](phase-2/10-progress-page.md) |
| 11 | A | [11 Language switcher](phase-2/11-language-switcher.md) |
| 21 | A | [21 Gamification UI and settings](phase-2/21-gamification-ui.md) |
| 22 | A | [22 Lorito mascot](phase-2/22-lorito-mascot.md) |
| 12 | B | [12 Library and add content](phase-2/12-library-and-add-content.md) |
| 13 | B | [13 Feeds](phase-2/13-feeds.md) |
| 14 | B | [14 Reader page](phase-2/14-reader-page.md) |
| 15 | B | [15 Reader word interaction](phase-2/15-reader-word-interaction.md) |
| 16 | B | [16 Reader article actions: similar articles and delete](phase-2/16-reader-article-actions.md) |
| 17 | C | [17 Exercise player](phase-2/17-exercise-player.md) |
| 18 | C | [18 Practice entry points, review mode switch, and AI unavailable states](phase-2/18-practice-and-ai-states.md) |
| 19 | C | [19 Learning path](phase-2/19-learning-path.md) |
| 20 | C | [20 Lesson player](phase-2/20-lesson-player.md) |
| 25 | C | [25 Admin curriculum](phase-2/25-admin-curriculum.md) |

## Phase 3: Hardening and demo readiness

| # | Spec |
|---|---|
| 26 | [26 Progressive web app](phase-3/26-pwa.md) |
| 27 | [27 States and accessibility audit](phase-3/27-states-and-accessibility.md) |
| 28 | [28 Responsive QA, performance, and copy review](phase-3/28-responsive-performance-copy.md) |

## After the hackathon (not in the current phase plan)

| # | Spec |
|---|---|
| 29 | [29 Leaderboard](later/29-leaderboard.md) |

Phase 0 is complete; its specs were refinements reconciled with the Phase 0 tickets. The leaderboard is outside the current plan.

## Open decision

**Leaderboard (29).** It returns other learners' display names and aggregate counts, which needs an explicit exception to the project's data isolation rule, limited to an aggregate-only, opt-in endpoint. Backend owners must record that exception before it is built, and a phase must be chosen for it. Opt-in as the default is also to be confirmed.

## Recorded assumptions to confirm with the backend

- Removing a feed keeps already-imported articles (13).
- Deleting an article keeps review items created from it (16).
- Lessons restart if a learner leaves mid-lesson; attempts are saved as they happen (20).
- Exercise explanations arrive as plain text (17).
- Reader labels are exposed only for unknown and learning words, an interpretation of the design doc's labeling rule (14).

## Review record: conflicts with the project specs

A teammate reviewed specs 01 to 05 against the project design and Phase 0/1 specs. These specs are detail references for the existing phase tickets, not a separate backlog or track. Where they differ from a ticket or the shared contracts, the ticket and contracts win.

Resolved in these specs:

- **Contracts.** 04 no longer defines local schemas; everything comes from `packages/contracts` after the applicable contract PR merges. Fixtures are validated against those schemas.
- **Dependencies and phases.** 01 depends on the Phase 0 scaffold; 04 depends on 02 and the contract baseline and is split (health/client/mocks/card in Phase 0; `useMe` in Phase 1); 03 has no user data in Phase 0; 05 starts after the Phase 1 contract merge.
- **Errors.** `network_error` and `invalid_response` are client-only and never enter the contracts; 204/no-body success needs an explicit marker (04).
- **Production mocks.** Development-only worker, bundle exclusion, and env-flag tests (04 item 16a, 01, 05).
- **Auth failure vs signed out.** Only `unauthenticated` redirects; other `useMe` failures show a retry state; late responses cannot repopulate the cache after logout (05).
- **Clarifications.** Password rules come from the shared contract schema; fixtures hold data and handlers hold behaviour; `?mock=http:<status>` replaces the invalid `error:server`; named exports only apart from tool config and Vercel entrypoints.

Approved by the frontend developer and applied (pending team PR review): bottom bar below `lg` (design doc and Phase 0 spec updated); Phase 0 malformed-payload test now expects `invalid_response`; Home stays at `/` through Phase 1 and Today replaces it in Phase 2 (post-login lands on `/`); `.specs/INDEX.md` lists this folder.
