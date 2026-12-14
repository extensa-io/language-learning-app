# 29 Leaderboard

Status: ready for review by the backend owners (needs a backend decision, see below). Roadmap item: Leaderboard Page.

Phase: none, after the hackathon (not in the current phase plan).

**Not in the current phase plan.** No phase from 0 to 6 includes a leaderboard or its backend endpoint, so this is unscheduled work after the hackathon phases, pending the backend decision below.

## Goal

A friendly leaderboard where learners can compare progress with others using display names and aggregate counts, such as XP, streaks, words known, and reviews completed.

## Depends on

- 02 Design system, 03 Responsive layout, 11 Language switcher (active language), 21 Gamification UI (gamification gate and settings tab), 10 Progress page (shared status vocabulary).

## Backend decision required (flagged, not decided here)

The project's data isolation rule says no route returns another user's data. A leaderboard returns other learners' display names and aggregated counts. Before this is built, the backend owners must record an explicit exception covering exactly this: an aggregate-only endpoint (MongoDB aggregation) that returns display name and counts, never email, ids that identify accounts, learning content, or per-item history, and only for learners who opted in. The frontend assumes that exception exists and is limited this way.

## In scope

1. **Route and navigation.** `/leaderboard`, a language-scoped view driven by the active language (11). Navigation gains a **Leaderboard** item, shown only when gamification is enabled for the active language (21), since the data is part of the game layer. Learners with it off who open the URL see a short explanation and a link to the Gamification settings tab.
2. **Opt-in.** A switch **Show me on the leaderboard** per language, next to the gamification switch in Settings (`/settings/gamification`), off by default unless the backend says otherwise. Copy explains plainly what others will see: display name and the counts shown, nothing else. It saves immediately with pending, success, and rollback behavior.
3. **Not opted in.** A learner who has not opted in can still view the board but sees a gentle prompt to join, and their own row does not appear. Whether non-participants may view is a backend rule; if it returns `forbidden`, the page shows the opt-in explanation instead.
4. **Boards.** Two period tabs, **This week** and **All time**, and a metric selector with the metrics the backend supports from the set: **XP**, **Streak**, **Words known**, **Reviews**, and **Lessons completed**. The metric list comes from the backend; unknown metrics are ignored. Tab and metric live in the URL so views can be linked.
5. **List.** An ordered list or table (design system table) with rank, an initials avatar generated from the display name, the display name, and the metric value. Ranks come from the backend including ties; the frontend sorts nothing. The top results are shown (count set by the backend) with a **Load more** button if the backend pages.
6. **Your row.** When the learner is on the board, their row is highlighted with a **You** label (text and styling, not color alone) and pinned below the list if they are outside the visible results, showing their rank gently ("You're #137"). Nothing is worded as last, worst, or behind.
7. **Freshness.** If the backend provides an "updated" time (aggregates may be cached), show "Updated 10 minutes ago". A refresh action respects rate limits.
8. **Empty and small boards.** With few or no participants, a warm message inviting others (and the opt-in prompt if the learner is not on it).
9. **Privacy and safety in the UI.** Display names are rendered as text only (never as markup), truncated safely, and never accompanied by email. No profile pages, messaging, or links to other learners.
10. **Loading and errors.** Skeleton rows; error with retry; `rate_limited`, `forbidden`, and `network_error` states.
11. **Accessibility.** Table or list semantics with headers, rank announced as text, medals or icons for top three accompanied by text, tabs and selector keyboard operable, live region for changing boards.
12. **Responsive.** Single column on mobile with compact rows; wider layout from `lg`; no horizontal scrolling at 320 px.

### Data

13. **Schemas (local placeholders):** leaderboard response (period, metric, entries with rank, display name, value, an opaque row key, and a flag for the viewer's own row; the viewer's own entry separately; updated time; available metrics), opt-in setting.
14. **Hooks:** `useLeaderboard({ lang, period, metric })`, `useLeaderboardOptIn(lang)` with a toggle mutation that invalidates the board.
15. **Mocks:** a populated board with ties, a small board, an empty board, the viewer inside the top results, outside it (pinned), and not opted in; names with unusual characters and long names; errors and `rate_limited`.

### Tests

16. - Board renders ranks, names, values, and ties exactly as sent; tabs and metric selector update the URL and request.
    - The viewer's row is labeled, and pinned when outside the visible list; not-opted-in state and the prompt.
    - Opt-in toggle saves with rollback on failure.
    - Names render as text only and truncate; no email or other fields appear.
    - Gamification off shows the explanation; navigation item hidden.
    - Empty, loading, error, `rate_limited`, and `forbidden` states; keyboard and narrow-screen behavior.

## Out of scope

- Friends, groups, challenges, comments, reactions, or any messaging.
- Profile pages or viewing another learner's progress.
- Prizes, badges, or notifications about rank changes.
- Admin management of the board (hiding users); the backend or admin specs may add it later.
- Real-time updates.

## Decisions and assumptions

- Opt-in is the recommended default for showing a person's name to others; if the team prefers opt-out, only the default and the copy change. **Confirm with the backend owners.**
- The board is per language and gated by gamification, matching where the data is accrued.
- Metrics are whatever MongoDB can aggregate per learner and the backend exposes; the frontend does not compute or rank.
- Copy never frames low rank negatively.

## Acceptance criteria

- With mocks, a learner opts in, switches periods and metrics, sees their own row highlighted or pinned, and opts out again, by keyboard and touch, in both themes at 320 px and 1440 px.
- Typecheck, lint, and tests pass.
