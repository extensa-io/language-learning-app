# Frontend specs

Detail specs for the items in `ROADMAP_FRONTEND.md`, grouped by the project phases in `.specs/language-learning-app/phases/`. Each spec is one file, written to be implemented against mock data first. The numeric prefix is a stable ID; the folder is the phase.

Shared decisions for all frontend specs:

- The web app lives in `apps/web`.
- Mock data comes from MSW, running in the browser dev server and in Vitest from one shared set of handlers. A flag switches the browser to the real API.
- Visual identity, component library, and breakpoints follow `.specs/language-learning-app/design.md`.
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
| 24 | [24 Admin usage](phase-1/24-admin-usage.md) |

## Phase 2: Placement and reviews

| # | Spec |
|---|---|
| 06 | [06 Language onboarding and Today page](phase-2/06-onboarding-and-today.md) |
| 07 | [07 Placement test](phase-2/07-placement-test.md) |
| 08 | [08 Daily review session](phase-2/08-review-session.md) |
| 10 | [10 Learner progress page](phase-2/10-progress-page.md) |
| 11 | [11 Language switcher](phase-2/11-language-switcher.md) |

## Phase 3: Content library and reader

| # | Spec |
|---|---|
| 12 | [12 Library and add content](phase-3/12-library-and-add-content.md) |
| 13 | [13 Feeds](phase-3/13-feeds.md) |
| 14 | [14 Reader page](phase-3/14-reader-page.md) |
| 15 | [15 Reader word interaction](phase-3/15-reader-word-interaction.md) |
| 16 | [16 Reader article actions: similar articles and delete](phase-3/16-reader-article-actions.md) |

## Phase 4: Exercises and feedback

| # | Spec |
|---|---|
| 17 | [17 Exercise player](phase-4/17-exercise-player.md) |
| 18 | [18 Practice entry points, review mode switch, and AI unavailable states](phase-4/18-practice-and-ai-states.md) |

## Phase 5: Curriculum, lessons, and gamification

| # | Spec |
|---|---|
| 19 | [19 Learning path](phase-5/19-learning-path.md) |
| 20 | [20 Lesson player](phase-5/20-lesson-player.md) |
| 21 | [21 Gamification UI and settings](phase-5/21-gamification-ui.md) |
| 22 | [22 Lorito mascot](phase-5/22-lorito-mascot.md) |
| 25 | [25 Admin curriculum](phase-5/25-admin-curriculum.md) |

## Phase 6: Hardening and demo readiness

| # | Spec |
|---|---|
| 26 | [26 Progressive web app](phase-6/26-pwa.md) |
| 27 | [27 States and accessibility audit](phase-6/27-states-and-accessibility.md) |
| 28 | [28 Responsive QA, performance, and copy review](phase-6/28-responsive-performance-copy.md) |

## Phase 7: After the hackathon (not in the current phase plan)

| # | Spec |
|---|---|
| 29 | [29 Leaderboard](phase-7/29-leaderboard.md) |

Phase 0 is already underway; its specs are refinements to reconcile with existing Phase 0 tickets. Phase 7 is outside the current plan.

## Open decision

**Leaderboard (29).** It returns other learners' display names and aggregate counts, which needs an explicit exception to the project's data isolation rule, limited to an aggregate-only, opt-in endpoint. Backend owners must record that exception before it is built, and a phase must be chosen for it. Opt-in as the default is also to be confirmed.

## Recorded assumptions to confirm with the backend

- Removing a feed keeps already-imported articles (13).
- Deleting an article keeps review items created from it (16).
- Lessons restart if a learner leaves mid-lesson; attempts are saved as they happen (20).
- Exercise explanations arrive as plain text (17).
- Reader labels are exposed only for unknown and learning words, an interpretation of the design doc's labeling rule (14).
