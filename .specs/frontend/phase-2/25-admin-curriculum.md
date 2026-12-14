# 25 Admin curriculum

Status: ready. Roadmap item: Admin Curriculum Page.

Phase: 2, Reviews, reading, practice, and lessons (area C · Practice and path).

## Goal

Admins generate a draft curriculum for a language, review its units, grammar points, vocabulary, and validation issues, and publish it so learners see it on their path.

## Depends on

- 02 Design system, 23 Admin users (admin navigation and guard), 19 Learning path (where a published curriculum appears).

## In scope

1. **Route.** `/admin/curriculum`, behind the admin guard.
2. **Language list.** One panel per available language showing the curriculum state: none, draft, or published (with date and version when provided), and issue counts for a draft.
3. **Generate draft.** A **Generate draft** button per language with a confirmation dialog explaining that it uses AI. Generation is asynchronous: the panel shows a "Generating…" state, refreshes on a short interval, and ends in a draft or a failure with a reason and retry. Generating while a draft exists asks to confirm replacing the draft; a published curriculum is never replaced by generating (publishing is separate). AI unavailable errors use the shared component from spec 18.
4. **Draft detail.** Opened from the panel. Shows units in order with CEFR level, title, can-do statements, vocabulary count, and grammar points with their prerequisites listed as text. The view is read-only; editing is out of scope.
5. **Validation issues.** A list grouped by severity: **Blocking** and **Warning**, each issue naming the unit or item and describing the problem in plain language, with links to the affected unit in the page. Counts appear in the header and the language panel.
6. **Publish.** A **Publish** button that is disabled while any blocking issue exists, with the reason shown beside it. Enabled, it opens a confirmation dialog describing the effect (learners will see the curriculum) and then publishes. Success shows a toast and the state updates to published; errors keep the dialog open.
7. **Published view.** A published curriculum is viewable in the same read-only detail. Unpublishing is not offered.
8. **Loading and errors.** Skeletons; errors with retry; `forbidden` shows the not-available page; `rate_limited` and `network_error` have friendly messages.
9. **Accessibility.** Expandable unit sections use proper disclosure semantics; severity uses icon and text; issue links move focus to the target unit.

### Data

10. **Schemas (local placeholders):** curriculum summary per language (state, version, dates, issue counts), curriculum detail (units, grammar points, vocabulary counts), validation issues (severity, location, message), generate and publish requests.
11. **Hooks:** `useCurriculumSummaries`, `useCurriculumDraft(lang)`, `useGenerateCurriculum`, `usePublishCurriculum`. Publishing invalidates the learning path (19).
12. **Mocks:** none, generating, draft with warnings only, draft with blocking issues, published, failed generation, and AI errors.

### Tests

13. - Panels show each state with the right actions; generation shows progress, ends in a draft or a failure; replacing a draft asks for confirmation.
    - Detail renders units, grammar points, and vocabulary counts; issues group by severity and link to units.
    - Publish is disabled with blocking issues and works without them, after confirmation; the learning path then shows the curriculum.
    - Learners cannot reach the page; AI unavailable and error states.

## Out of scope

- Editing units, lessons, or vocabulary; manual curriculum authoring.
- Unpublish, versioning history, comparing drafts.
- Previewing lessons as a learner.

## Decisions and assumptions

- Read-only review keeps the admin's role to approve or regenerate.
- A published curriculum cannot be accidentally overwritten by generation.

## Acceptance criteria

- With the mock admin, generate a draft, read its issues, publish it once clean, and see it appear on a learner's path, by keyboard, at 320 px and 1440 px.
- Typecheck, lint, and tests pass.
