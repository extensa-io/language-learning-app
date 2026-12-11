# 24 Admin usage

Status: ready. Roadmap item: Admin Usage Page.

Phase: 1, Accounts and AI access.

## Goal

Admins see how much AI the app is using and what it costs, by user, by feature, and by model, over a chosen period, so they can manage the shared budget.

## Depends on

- 02 Design system (table, tabs), 23 Admin users (admin navigation, guard, currency formatting).

## In scope

1. **Route.** `/admin/usage`, behind the admin guard; learners get the not-available page.
2. **Date range.** A range picker defaulting to **this month**, with presets (this month, last month, last 7 days, last 30 days) and a custom start and end. Dates are interpreted by the backend; the frontend sends and displays calendar dates. A start after the end is blocked with a clear message; the maximum range is whatever the backend allows and its error is shown if exceeded.
3. **Group by.** Tabs **User**, **Feature**, **Model**, each with its own URL state so the view survives reload and links.
4. **Table.** One row per group: name, calls, tokens (input and output, or the total if that is what is provided), and cost in USD. Sorted by cost descending by default; sortable by column. Totals row at the top or bottom as provided by the backend. Numbers use locale formatting with tabular numerals.
5. **Cost bars.** In the cost column, a horizontal bar sized relative to the largest cost in the view, built with plain CSS, with the number always shown as text; the bars carry no information the numbers do not.
6. **User grouping.** Shows user email and name only (accounts and usage metadata); no learning content.
7. **Empty, loading, and errors.** Empty period explains that nothing was used; skeleton rows; error with retry, including `rate_limited`, `forbidden`, and `network_error`.
8. **Accessibility and responsive.** Proper table semantics with sortable headers announced; on narrow screens rows become cards with labeled fields; range picker fully keyboard operable.

### Data

9. **Schemas (local placeholders):** usage summary for a range and grouping (rows with key, label, calls, tokens, cost; totals).
10. **Hooks:** `useUsage({ range, groupBy })`.
11. **Mocks:** a month of usage across several users, features, and models; an empty range; large costs; failures.

### Tests

12. - Default is this month grouped by user; changing tabs and range requests the right parameters and keeps state in the URL.
    - Rows, totals, sorting, bars (text always present), and currency formatting.
    - Invalid range blocked; empty, loading, error, `forbidden` states; learners cannot reach the page.
    - Narrow-screen cards.

## Out of scope

- Charts over time, exports, alerts, and editing budgets (budgets live on Admin users).
- Per-request logs or any content.

## Decisions and assumptions

- CSS bars rather than the charting library, since they sit inside a table and mirror its numbers.
- Money is shown in USD.

## Acceptance criteria

- With mocks, an admin changes range and grouping and reads usage by user, feature, and model, by keyboard, at 320 px and 1440 px in both themes.
- Typecheck, lint, and tests pass.
