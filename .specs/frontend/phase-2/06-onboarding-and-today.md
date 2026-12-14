# 06 Language onboarding and Today page

Status: ready. Roadmap items: Language Onboarding, Today Page (enrollment and review-due parts only).

Phase: 2, Reviews, reading, practice, and lessons (area A · Review and Today).

## Goal

A learner with no enrollment picks a language and is sent toward placement. A learner with enrollments lands on Today and sees what is due for each language. This is the front door of the learning loop.

## Depends on

- 02 Design system, 03 Responsive layout, 04 API client and mocks, 05 Authentication and guards.

## Background

Four launch languages in European variants: French (`fr-FR`), Spanish (`es-ES`), Italian (`it-IT`), Portuguese (`pt-PT`). Languages are data from the API, never hard-coded in components. The Home route from 01 becomes Today.

## In scope

### Today page (`/`)

1. **Route and navigation.** Today is the Home route and the first navigation item. The 01 placeholder content is replaced; the API status card moves to the design system showcase route (not shown to learners).
2. **No enrollments state: onboarding.** A short welcome in the app's warm tone and a card for each available language. Each card shows the language name and its variant (for example "Spanish, Spain"). No descriptions or marketing copy. Choosing a card enrolls immediately on click (no confirm step), with a pending state on the card, and navigates to `/learn/:lang/placement`.
3. **Start from scratch.** Each language card, or the confirmation after choosing, offers a small "Start from scratch" link for complete beginners that enrolls and skips placement, going to Today instead. What "from scratch" means for the learner's starting path is the backend's concern; the frontend sends the choice and reflects the result.
4. **Enrolled state.** A card per enrolled language (with a placement status from spec 07: not started, in progress, or complete; when not complete the card shows "Take the placement test" or "Continue placement" in place of the review button) showing: language name and variant, the number of items due today, and a primary "Start review" button linking to `/learn/:lang/review`. An "Add a language" entry (also reachable via `?add=language`, used by the language switcher in spec 11) opens the same language choices, minus languages already enrolled. There is no gating in the frontend (for example, placement does not need to be finished first).
5. **Nothing due.** A card with zero due shows a friendly message in the design doc's tone, for example "You're all caught up", and no review button. A secondary suggestion to read an article appears only once the Library destination is marked available in the navigation config (03); until then the message stands alone.
6. **Loading and error states.** Skeleton cards while loading; a clear error card with retry for failures, including `rate_limited` and `network_error`.
7. **Ordering.** Enrolled languages are listed in a stable order (most recently active first, falling back to enrollment date). Final rule decided with the data shape.
8. **Placeholder routes.** `/learn/:lang/placement` and `/learn/:lang/review` exist as placeholder pages ("coming soon" in the design doc's tone, inside the layout) until specs 07 and 08 replace them. Unknown or non-enrolled `:lang` values show the not-found page.

### Data

9. **Schemas (local, placeholder for contracts):** `languages` (code, name, variant) and `enrollments` (language code, created date, due count, optional last activity). Added to `src/api/schemas/` per 04.
10. **Hooks:** `useLanguages`, `useEnrollments`, and `useEnroll` (mutation). Enrolling invalidates enrollments and updates the Today view without a manual refresh. Mutation errors are typed (for example `conflict` if already enrolled) and shown as a toast plus inline message where appropriate.
11. **Mock handlers and fixtures:** the four languages; a learner with no enrollment, one with a single enrollment and some due items, one with multiple enrollments including one with zero due. The mock user choice follows the existing `?user=` parameter; enrollment state is held in the in-memory store. A new URL parameter (for example `?mock=new` to start with no enrollments) is added to the simulated conditions.

### Navigation

12. **Learn** is not marked available yet; it appears when later specs ship the learn routes. Today's cards link into the learn routes directly.

### Tests

13. - Learner with no enrollments sees the four language cards with name and variant; choosing one enrolls and navigates to placement.
    - "Start from scratch" enrolls, skips placement, and lands on Today with the new card.
    - Learner with enrollments sees a card per language with the right due counts and a working Start review link.
    - Zero due shows the caught-up message with no review button; the article suggestion is absent while Library is unavailable and present when it is marked available.
    - "Add a language" excludes already enrolled languages.
    - Enrolling in the same language twice shows the `conflict` message without breaking the page.
    - Loading skeletons, error with retry, and `rate_limited` render.
    - Placeholder routes render; a non-enrolled or unknown `:lang` shows not-found.

## Out of scope

- The placement flow itself (07) and review sessions (08).
- Next-lesson card, XP, streaks, and other gamification (added by lessons and gamification specs).
- Language switcher in the layout (own spec).
- Unenrolling or removing a language.
- Progress statistics (own spec).

## Conventions

- Language names, variants, and codes come from the API; no hard-coded language lists in components.
- Design system components and semantic tokens only; copy follows the design doc's tone (warm, direct, no guilt).
- Cards are keyboard-operable with visible focus and meaningful accessible names (for example "Enroll in Spanish, Spain").

## Acceptance criteria

- A new mock learner can enroll in each of the four languages and reach the placeholder placement page; "Start from scratch" returns to Today with the card.
- Today reads correctly at 320, 768, and 1440 px, with cards stacking and then flowing into a grid.
- No language code or name is hard-coded outside fixtures.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: enrolling is immediate on click; no gating on adding languages; the API status card moves to the showcase route.
