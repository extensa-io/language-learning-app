# 13 Feeds

Status: ready. Roadmap item: Feeds Page.

Phase: 2, Reviews, reading, practice, and lessons (area B · Read).

## Goal

Learners subscribe to RSS feeds in the language they are studying so fresh articles arrive in their library, and can see whether each feed is healthy, refresh it, or remove it.

## Depends on

- 02 Design system, 03 Responsive layout, 04 API client and mocks.
- 11 Language switcher (active language), 12 Library and add content (article lists, Manage feeds entry point).

## In scope

1. **Route and entry.** `/learn/:lang/feeds`, reached from a **Manage feeds** link in the Library header (12). It is not a primary navigation item. Requires an enrollment for `:lang`; otherwise not-found. Includes a link back to the Library.
2. **Add a feed.** One URL field and an **Add feed** button. The only client rules are required and a well-formed http or https URL. The backend decides whether the address is a feed or a site that has one, and whether it is allowed; typed errors appear beside the field (no feed found, could not be fetched or not allowed, duplicate feed, feed limit reached, `rate_limited`, `network_error`). Input is preserved on error; the button shows a pending state and cannot be double-submitted. On success the feed appears in the list and a toast confirms.
3. **Feed list.** One row per feed (cards on narrow screens, a table from `md` using the design system table): feed title (falling back to its domain), the domain, **last fetched** as a relative time with the exact time on hover and focus, and **articles added** by the last fetch. Order is newest subscription first.
4. **Health.** A feed whose last fetch failed shows an error badge (text and icon, not color alone) and a plain-language reason from the backend's typed error, with the failure time. A healthy feed shows nothing extra. A feed never fetched yet shows "Waiting for first fetch".
5. **Refresh now.** A per-row button that asks the backend to fetch immediately. The row shows a busy state, then updated last-fetched and article counts. Failures show on the row; `rate_limited` shows a friendly "try again in a moment" message and the button re-enables.
6. **Remove.** A per-row remove action opens a confirmation dialog naming the feed and stating that articles already imported stay in the library (assumption below). Confirming removes the row and shows a toast; an error keeps the row and shows a message.
7. **Empty state.** Warm, short explanation of what feeds do with an **Add feed** prompt focused on the field.
8. **Loading and errors.** Skeleton rows; error state with retry, including `rate_limited` and `network_error`.
9. **Accessibility.** Rows are real list or table semantics, actions have names that include the feed ("Refresh Le Monde"), dialogs trap focus and return it, status changes are announced politely.

### Data

10. **Schemas (local placeholders):** feed (id, title, URL, domain, last fetched, last fetch status with typed error, articles added last time), add-feed request, typed errors.
11. **Hooks:** `useFeeds(lang)`, `useAddFeed`, `useRefreshFeed`, `useRemoveFeed`; adding or refreshing invalidates the feed list and the library lists (12).
12. **Mocks:** empty, healthy, failing, and never-fetched feeds; magic URLs for each typed error; refresh adds a new Processing article to the library mock; removal leaves existing articles.

### Tests

13. - List renders healthy, failing, and never-fetched states with the right text; relative and exact times.
    - Add feed validates client rules only, shows each typed error beside the field with input preserved, and blocks double submission.
    - Refresh shows busy then updated values; failure and `rate_limited` states.
    - Remove requires confirmation, mentions imported articles staying, and handles errors.
    - Empty state, loading, error with retry; non-enrolled language shows not-found; Manage feeds link from Library works.

## Out of scope

- Per-feed settings (frequency, filters), OPML import or export, feed folders.
- Showing a feed's articles on this page (they appear in the Library).
- Scheduling UI (fetching schedule is the backend's concern).

## Decisions and assumptions

- Separate page linked from Library, not a tab, because feed management is occasional.
- Single URL field with backend discovery; the frontend does no feed detection.
- Removing a feed leaves already-imported articles in the library. **Assumption to confirm with the backend**; if articles are removed too, only the confirmation text changes.
- Feed limits and timing are backend rules; the frontend shows whatever typed error it returns.

## Acceptance criteria

- With mocks, a learner adds, refreshes, and removes feeds, and sees each typed error without losing input; everything works by keyboard and at 320 px with no horizontal scrolling.
- Typecheck, lint, and tests pass.
