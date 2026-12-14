# 10 Learner progress page

Status: ready. Roadmap item: Learner Progress Page.

Phase: 2, Reviews, reading, practice, and lessons (area A · Review and Today).

## Goal

A per-language page where a learner sees how they are doing: how many words they know, what is due, and how consistently they have been reviewing. It is the stats side of a learner's profile.

## Depends on

- 02 Design system, 03 Responsive layout, 04 API client and mocks.
- 06 Onboarding and Today (language cards link here), 08 Review session (what the numbers reflect).

## In scope

### Page (`/learn/:lang/progress`)

1. **Route guard.** Requires an enrollment for `:lang`; otherwise not-found. A language without completed placement still renders the page, in its empty state.
2. **Entry points.** Each enrolled language card on Today (06) gains a **Progress** link. Learn navigation gains a Progress entry later when the Learn destination ships; this spec does not mark Learn available.
3. **Header.** Language name and variant, and a link back to Today.
4. **Summary tiles.** Three values from the backend, shown as stat tiles with plain labels:
   - **Estimated known words**.
   - **Due today** (with a Start review link when greater than zero, matching Today's behavior).
   - A tile per word status with its count. Status names are the app-wide words (unknown, learning, known, ignored) and the page renders every status the backend returns (including ignored, even at zero), using a small display map with a readable fallback for any status it does not recognize. The same words are used on every screen.
5. **Reviews chart.** A bar chart of reviews completed on each of the last 7 days, one bar per day showing total reviews (not split by rating), with the day label and count. Today's bar is visually distinguished (by more than color alone, for example a label and outline). Days with zero reviews show an empty baseline, not a missing bar. The y-axis uses whole numbers. Hovering or focusing a bar shows its date and exact count.
6. **Day labels.** The backend sends each day as a UTC calendar date (the app has no user timezones). The frontend only formats those dates for display (weekday and short date) and does no timezone arithmetic; formatting must not shift the date across midnight.
7. **Chart accessibility.** The chart has an accessible name and a text equivalent: a visually hidden data table of the same seven days and counts, plus a one-sentence summary (for example "42 reviews in the last 7 days"). Keyboard users can reach each bar's value. Bars do not rely on color alone and meet contrast requirements in both themes.
8. **Reduced motion.** Chart entry animation is disabled when `prefers-reduced-motion` is set.
9. **Empty state.** A brand-new enrollment (all counts zero, no reviews) shows warm, encouraging copy ("Your progress will appear here once you start reviewing") with a link to the next logical step (placement if not complete, otherwise Start review), instead of a wall of zeros. The chart area shows its own empty message.
10. **Loading and errors.** Skeleton tiles and a chart-shaped skeleton; error state with retry, including `rate_limited` and `network_error`.
11. **No gamification here.** No streaks, XP, or levels; those arrive with the gamification specs, which may add their own tiles.

### Charting library

12. **Library choice.** Use the shadcn/ui chart component, which wraps Recharts and fits the existing shadcn/ui and Tailwind stack. It is added through the shadcn CLI into `src/components/ui/`, themed with the design tokens, and reusable by later specs (for example admin usage). Verify the current shadcn chart and Recharts versions and APIs against live documentation when implementing, and record the versions chosen.
13. **Code splitting.** The page and the chart library load lazily (route-level split) so they do not enlarge the initial bundle.
14. **Dependency handling.** Adding the library is a dependency change and follows the repository's dependency-change rules for manifests and lockfile.
15. **Chart wrapper.** A small local `BarChart`-style component owns the library details (tooltip, axes, token colors, accessible table), so pages never use Recharts primitives directly and the library can be swapped later.

### Data

16. **Schemas (local placeholders, per 04):** progress summary with estimated known words, due today, status counts (array of status and count), and reviews for the last 7 days (array of date and count).
17. **Hooks:** `useProgress(lang)`, refetched when a review session ends so counts are fresh after reviewing.
18. **Mock handlers and fixtures:** a new enrollment (all zeros), a mid-way learner with plausible numbers, a learner with a zero-review day inside the week, and one with an unrecognized status value. Stateful: completing a review session in the mock updates counts and today's bar. Simulated conditions from 04 apply.

### Tests

19. - Tiles show the backend's values; statuses render with their display names and an unknown status falls back readably.
    - Chart renders seven bars with the right counts, a zero day, and today's distinction; the hidden data table matches the chart data.
    - Day labels match the dates sent and do not shift across midnight in a non-UTC test timezone.
    - Empty state for a new enrollment with the right next-step link (placement incomplete versus review).
    - Due today greater than zero shows Start review; zero does not.
    - Reduced motion disables animation.
    - Loading, error with retry, and `rate_limited`.
    - Non-enrolled language shows not-found; the Today card Progress link navigates here.
    - After finishing a mock review session, the progress numbers reflect it.

## Out of scope

- Streaks, XP, levels, leaderboards (gamification specs).
- Date range selection, longer histories, per-day drill-down.
- Reviews broken down by rating or accuracy (can be a later enhancement).
- Exporting data.
- Cross-language combined totals.

## Conventions

- Semantic tokens only for chart colors; both themes meet contrast requirements.
- The frontend displays backend numbers; it computes nothing about known words or scheduling.
- Warm copy; zeros are presented encouragingly, never as failure.

## Acceptance criteria

- With mock data, the page shows summary tiles and a seven-bar chart in both themes with correct accessible text equivalents.
- A new mock enrollment shows the encouraging empty state, not zeros.
- Completing a mock review session and returning shows updated numbers.
- Page and chart code are not in the initial bundle (verified in a production build).
- Usable at 320 px with no horizontal scrolling; chart labels remain legible.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: chart shows total reviews per day only; every status the backend returns is shown; the shadcn chart (Recharts) library is approved.
