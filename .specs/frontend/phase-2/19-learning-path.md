# 19 Learning path

Status: ready. Roadmap item: Lessons Page (the path), plus the Today lesson card.

Phase: 2, Reviews, reading, practice, and lessons (area C · Practice and path).

## Goal

Beginners see a visual path of units for their language, know which are available, and can start the next lesson from the path or from Today.

## Depends on

- 02 Design system, 03 Responsive layout, 04 API client and mocks.
- 06 Onboarding and Today (language cards), 11 Language switcher (language-scoped navigation).

## Background

Curricula cover A1 and A2 with 12 to 16 units per language, generated and published by an admin (spec 25). Each unit carries a CEFR level, plain-language can-do statements, and a status the backend computes from prerequisites: locked, available, or completed. The frontend displays statuses and never works out prerequisites or unlocking.

## In scope

### Path page (`/learn/:lang/path`)

1. **Route and navigation.** Requires an enrollment for `:lang`; otherwise not-found. **Learn** is the navigation item pointing here (language-scoped, 11) and is marked available when this ships.
2. **Layout.** A vertical sequence of unit cards connected by a line, grouped under CEFR level headings (for example A1, then A2). The first unit that is available and not completed is marked as the current step and scrolled into view on load.
3. **Unit card.** Unit number and title, CEFR level label, two or three can-do statements in plain language ("I can introduce myself"), and a status:
    - **Completed:** check icon and "Completed".
    - **Available:** a **Start** or **Continue** button (Continue when partly done, if the backend reports it).
    - **Locked:** lock icon, muted styling, and a one-line reason when the backend provides one (for example "Finish Unit 3 first"); not focusable as an action, but readable.
    Status is always communicated with an icon and text, never color alone.
4. **Starting a lesson.** Available and completed units link to `/learn/:lang/lesson/:unitId` (placeholder until spec 20). Completed units can be revisited.
5. **No curriculum yet.** If no curriculum is published for the language, a warm "Lessons for this language are coming soon" state with a link to the Library. If the learner is on the placement-based path rather than the beginner path, the page still renders but its header suggests the Library as the main way to learn (copy only; the page remains reachable).
6. **Summary line.** "X of Y units completed" with a progress bar, from backend counts.
7. **Loading and errors.** Skeleton cards; error state with retry, including `rate_limited` and `network_error`.
8. **Accessibility.** The path is an ordered list; the current step is announced ("Current: Unit 4"); locked units explain why to assistive technology.
9. **Responsive.** One column on mobile with comfortable spacing; from `lg` a wider centered column (no zig-zag layouts that break reading order).

### Today lesson card

10. **Next lesson.** On Today (06), a learner on the beginner path sees a **Next lesson** card for the active language: unit title, CEFR level, and a primary **Start lesson** button linking to the lesson player. When every unit is complete, the card says so and points to the Library. Learners without a published curriculum see no lesson card.
11. **Placement.** The card appears alongside the review card; due reviews remain the first action.

### Data

12. **Schemas (local placeholders):** curriculum path (units with id, order, title, level, can-do statements, status, optional locked reason), completion counts, and the Today next-lesson summary.
13. **Hooks:** `useLearningPath(lang)`, `useNextLesson(lang)` (part of the Today data); completing a lesson (spec 20) invalidates both.
14. **Mocks:** a published A1 and A2 path with a mix of completed, available, and locked units; an unpublished language; a fully completed path; the beginner and non-beginner learners.

### Tests

15. - Path renders units grouped by level with can-do statements and correct status styling, with icons and text.
    - Current step is marked and scrolled into view; locked units are readable but not actionable and explain why.
    - Start and Continue link to the lesson route; completed units can be revisited.
    - No-curriculum state; fully completed state; loading, error, `rate_limited`.
    - Today shows the Next lesson card only for the right learners and links correctly; Learn navigation points at the path.

## Out of scope

- Admin curriculum generation and publishing (spec 25).
- The lesson itself (spec 20).
- Skipping ahead, testing out of units, unit-level progress details.
- Gamification elements on the path (spec 21 may add small indicators).

## Decisions and assumptions

- Learn in the navigation means the path; Library and Today cover everything else.
- Locked units are visible so learners can see where they are going.
- The backend supplies the locked reason text; the frontend does not infer prerequisites.

## Acceptance criteria

- With mocks, a beginner opens the path, sees where they are, and starts the next lesson from either the path or Today, at 320 px and 1440 px in both themes.
- Typecheck, lint, and tests pass.
