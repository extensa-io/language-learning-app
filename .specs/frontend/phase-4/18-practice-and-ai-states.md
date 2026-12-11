# 18 Practice entry points, review mode switch, and AI unavailable states

Status: ready. Roadmap items: Practice This Article, Review Mode Switch, AI Unavailable States.

Phase: 4, Exercises and feedback.

## Goal

Give learners ways into the exercise player (practice an article, or review in context) and handle gracefully the case where AI is not available, while flashcards stay usable.

## Depends on

- 17 Exercise player, 16 Reader article actions (reserved practice slot), 08 Review session (mode seam), 09 Settings (AI access).

## In scope

### Practice this article

1. **Entry.** A **Practice this article** button in the slot reserved at the end of the reader (16), for ready articles only.
2. **Route.** `/learn/:lang/practice/article/:articleId`. Requires an enrollment and an owned article; otherwise not-found (same page for missing and foreign articles).
3. **Loading the set.** The backend returns the article's exercise set or reports it is being prepared. While preparing, the page shows "Preparing your exercises…" and refreshes on a short interval until ready, with a cancel back to the article. A failed preparation shows a plain reason and a **Try again**.
4. **Player and summary.** Uses the exercise player (17). Summary actions: **New set** (asks the backend to generate another set, showing the same preparing state), **Back to the article**, and **Back to Today**.
5. **New set** is also available from the page header while practicing, with a confirmation only if the learner has answered something in the current set.

### Review mode switch

6. **Switch.** On the review session page (08), a segmented control **Flashcards | In context**, remembered per language on the device. Flashcards is the default and works without AI.
7. **In context.** Fetches the in-context review queue and runs it through the exercise player; results feed the learner's reviews through the backend. The summary shows counts by verdict. The queue and sizing are the backend's decisions.
8. **Switching mid-session** is not offered; the switch is on the start of a session and the learner exits to change it.

### AI unavailable states

9. **One shared component** renders the unavailable states for any AI-dependent feature:
    - **Needs a key** (`needs_api_key`): explains that exercises need an AI key, links to `/settings/ai`, and mentions asking an admin about shared access.
    - **Budget reached** (`budget_exceeded`): plain explanation that the shared monthly budget is used up, that it resets, and that adding their own key restores access now.
    - **Provider problem** (`provider_error`): says the AI service had a problem, offers retry, and links to the AI access tab.
    Tone is calm and never blames the learner.
10. **Where it appears.** In place of the player on the practice page and in place of the in-context mode content; also as the failure result when set generation or queue fetching returns these errors. The shared component accepts what to offer as the fallback: flashcards in review contexts, the article elsewhere.
11. **Pre-check.** When AI access data (09) already shows no source, the In context option shows a small inline hint before selection and the practice button remains clickable (the typed response is authoritative).

### Data

12. **Schemas and hooks (local placeholders):** article exercise set (status, exercises), generate-new-set request, in-context review queue. Hooks `useArticleExercises(articleId)`, `useNewExerciseSet`, `useContextQueue(lang)`.
13. **Mocks:** a ready set, a set that is preparing then ready, a failed preparation, empty context queue, and each AI error through the simulated conditions.

### Tests

14. - Practice button shows only for ready articles and leads to the practice route; foreign or missing articles show not-found.
    - Preparing state polls until ready and stops; failure offers retry; New set works and confirms only after answers.
    - Mode switch persists per language, defaults to flashcards, and In context uses the player and its summary.
    - Each AI unavailable state renders its message, link, and fallback action; flashcards remain fully usable when In context is unavailable.
    - The pre-check hint appears when the learner has no AI source.

## Out of scope

- Exercise generation settings (difficulty, types, length).
- Practice for feeds or libraries as a whole.
- Admin-side budget changes (admin specs).
- Offline practice.

## Decisions and assumptions

- Mode choice lives on the device (`localStorage`) and is not synced.
- The typed error from the backend is authoritative; the pre-check is only a hint.
- Starting an in-context session is a fresh queue each time, as with flashcards.
- Practice is for one article at a time.

## Acceptance criteria

- With mocks, a learner practices an article end to end, requests a new set, runs an in-context review, and sees each unavailable state with flashcards still working, by keyboard and touch.
- Typecheck, lint, and tests pass.
