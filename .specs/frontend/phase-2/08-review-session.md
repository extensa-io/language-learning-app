# 08 Daily review session

Status: ready. Roadmap item: Daily Review Page.

Phase: 2, Reviews, reading, practice, and lessons (area A · Review and Today).

## Goal

A learner works through the words due today as flashcards: see the word, recall, reveal, rate. Scheduling is entirely the backend's job; the frontend shows the queue it is given and sends back ratings.

## Depends on

- 02 Design system, 03 Responsive layout, 04 API client and mocks.
- 06 Onboarding and Today (Start review link, due counts, the placeholder `/learn/:lang/review` route this spec replaces).

## Background

Ratings are Again, Hard, Good, and Easy. The frontend never computes due dates, intervals, or ratings from anything but the learner's explicit choice. Glosses are English and may be unavailable for a word (for example when no AI access is set up); the flashcard must degrade gracefully. An in-context review mode arrives in a later spec; this one leaves a seam for it without building it.

## In scope

### Session (`/learn/:lang/review`)

1. **Route guard.** Requires an enrollment for `:lang`; otherwise not-found. If placement for that language is not complete, redirect to Today where the placement prompt is shown (06/07).
2. **Queue.** On entry the frontend requests the due queue from the backend and works through it in the order given. The frontend has no scheduling, ordering, filtering, or session-length logic and applies no cap; the backend decides queue size. The queue size at session start sets the progress total.
3. **Card front.** The lemma in large type (Literata) and its part of speech, with a **Show answer** button. Space or Enter also reveals on desktop.
4. **Card back (after reveal).** The English gloss below the lemma. If no gloss is available, a gentle note ("No translation available yet") with a link to the AI access tab at `/settings/ai` (shown only when that destination is available; otherwise the note stands alone). The front stays visible so the learner sees word and answer together.
5. **Rating.** Four buttons, **Again, Hard, Good, Easy**, visible only after reveal. Keys `1` to `4` rate on desktop; shortcut hints show on desktop widths only and never replace the buttons. Touch targets at least 44 px. Layout is a two-by-two grid below `sm` and a single row from `sm`. Buttons are distinguishable by label and not by color alone.
6. **Submitting ratings.** Each rating is sent immediately and the next card appears without waiting for the response. Pending submissions are tracked; a failed submission is retried and, if it still fails, the learner is told and offered a retry without losing their place. A rating is never silently dropped. Double-pressing a key cannot rate the same card twice.
7. **Progress.** A progress bar and "card X of Y" using design system components, announced politely to screen readers. Y is fixed for the session.
8. **Leaving mid-session.** An "Exit" control returns to Today; no confirmation is needed because every rating has already been submitted. Closing the tab loses nothing already rated. Returning later fetches a fresh queue.
9. **Session summary.** When the queue is exhausted: a warm completion message, counts of cards reviewed and how many were rated Again, Hard, Good, and Easy (counted from the learner's own ratings in this session), and a single **Back to Today** button (no "Review more" action). No streaks, scores, or XP (later specs). The summary waits until all pending submissions have settled.
10. **Nothing due.** Visiting review with an empty queue shows the "You're all caught up" state with a link back to Today, not an empty card.
11. **Loading and errors.** Skeleton card while fetching the queue; error state with retry for `network_error`, `rate_limited`, and unexpected failures.
12. **Mode seam.** The session component receives its card renderer by mode (flashcard only for now) so the later in-context mode plugs in without restructuring. No mode switch is shown.
13. **Accessibility.** After reveal, focus moves to the rating group (or the first rating button) and the revealed gloss is announced; after rating, focus returns to the next card's reveal button. Reduced motion disables any flip or slide transitions.

### Data

14. **Schemas (local placeholders, per 04):** due queue (items with id, lemma, part of speech, nullable gloss), review answer submission (item id, rating), and the rating enum.
15. **Hooks:** `useReviewQueue(lang)` and `useSubmitReview` (mutation with typed errors). Submitting does not refetch the queue mid-session; it invalidates enrollments (due counts) when the session ends.
16. **Mock handlers and fixtures:** queues of different lengths including empty, an item with a null gloss, and a long queue; stateful so ratings are recorded and the due count on Today drops afterward. Simulated conditions from 04 apply, including forced failure on submit.

### Tests

17. - Card front shows lemma and part of speech; the answer and ratings are hidden until reveal; Space and Enter reveal.
    - Each rating button sends the right item id and rating, and the next card appears immediately.
    - Keys `1` to `4` rate only after reveal; they do nothing before reveal.
    - Null gloss shows the unavailable note with the settings link only when settings is available.
    - Progress advances; pending and failed submissions retry and surface a message; a rating is never dropped or double-sent.
    - Summary shows correct counts and waits for pending submissions; Back to Today updates the due count.
    - Empty queue shows the caught-up state; loading and error states render, including `rate_limited`.
    - Non-enrolled language shows not-found; unplaced language redirects to Today.
    - Focus moves as specified after reveal and after rating.

## Out of scope

- In-context (exercise-based) review mode and the mode switch (later spec).
- Undo of a rating (deliberately omitted; scheduling revert is a backend concern).
- Streaks, XP, and celebrations (gamification specs).
- Audio and speaking.
- Adding, suspending, or editing cards.
- Review statistics (progress spec).

## Conventions

- Reading text (the lemma) uses the design system's reading class.
- Warm, encouraging copy per the design doc; no guilt about wrong answers or backlog.
- Semantic tokens and design system components only; no hard-coded languages.

## Acceptance criteria

- A mock learner can run a full session by mouse, touch, and keyboard alone (Space/Enter to reveal, 1 to 4 to rate), see the summary, and return to Today with the due count reduced.
- A failed submission never loses a rating and never blocks the next card.
- The session is usable at 320 px with no horizontal scrolling; rating buttons stay reachable without scrolling on a phone.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: rating buttons are a two-by-two grid below `sm` and a row from `sm`; the summary offers Back to Today only; no frontend session cap.
