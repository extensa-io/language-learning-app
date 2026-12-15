# 15 Reader word interaction

Status: ready. Roadmap items: Reader Word Popover, Reader Keyboard Navigation.

Phase: 2, Reviews, reading, practice, and lessons (area B · Read).

## Goal

Learners tap or select a word in the reader to see what it means and add it to their reviews, and keyboard users can move through the words they do not know yet. Adding a word updates every occurrence on the page immediately.

## Depends on

- 14 Reader page (tokens, statuses, header meter).
- 02 Design system (popover), 08 Review session (words added here become review items), 09 Settings (AI access link for missing glosses).

## In scope

### Popover

1. **Opening.** Clicking or tapping a word, or pressing Enter on a focused word, opens a popover anchored to it. Unknown, learning, and known words open it; ignored words and punctuation do not. Only one popover is open at a time; Escape or an outside tap closes it and returns focus to the word.
2. **Content.** The lemma in large type with its part of speech, the surface form if it differs, the word's current status in text, and the English gloss. If no gloss is available, a gentle note with a link to `/settings/ai` (shown only when that destination is available). The word info loads lazily on open and is cached per lemma; it is prefetched on hover and focus so the popover usually opens instantly. A loading skeleton and an error with retry cover the rest.
3. **Add to my reviews.** For unknown words, a primary **Add to my reviews** button. For learning words, a disabled "In your reviews" state. For known words, a "You know this word" state with no action.
4. **Immediate update.** Pressing Add updates the status of **every occurrence of that lemma** on the page at once (unknown to learning) without a reload, sends exactly one request for the lemma, and announces "Added to your reviews" politely. If the request fails the change is rolled back, the popover shows an error with retry, and nothing is left in a half-updated state. Double presses cannot send two requests.
5. **Meter.** After a successful add, the header meter value is refreshed from the backend; the previous value stays visible until the new one arrives.
6. **Narrow screens.** The popover must remain fully on screen at 320 px (collision handling) with touch targets of at least 44 px and without covering the sticky header's controls.
7. **Reduced motion.** Popover transitions respect `prefers-reduced-motion`.

### Keyboard navigation

8. **Roving focus.** The reader is a single tab stop: Tab enters the text, and arrow keys move focus between **unknown words** (Right and Down to the next, Left and Up to the previous), scrolling the word into view below the sticky header. Tab leaves the reader instead of stepping through hundreds of words.
9. **Opening and closing.** Enter opens the popover for the focused word; focus stays inside the popover (Add button first), and Escape closes it and returns focus to the word. After adding, focus returns to the word and moves on with the next arrow press, and the next unknown word is the one after it (words just added are no longer unknown).
10. **No unknown words.** If the article has none left, arrow keys do nothing and a polite message notes "No unknown words left in this article."
11. **Hints.** A discreet keyboard hint in the legend popover (14) lists the shortcuts; no hints are shown on touch-only layouts.
12. **Screen readers.** The focused word is announced with its status; the popover is a labelled dialog region and its content is announced when it opens.

### Data

13. **Schemas (local placeholders):** word info (lemma, part of speech, gloss or null, status), add-to-reviews request and result (lemma id, new status).
14. **Hooks:** `useWordInfo(lemmaId)`, `useAddWord`. `useAddWord` updates the article's token statuses for the lemma optimistically, rolls back on error, and refreshes the article meter and progress data (10) on success.
15. **Mocks:** word info with and without a gloss, an add that succeeds, fails, or is rate limited; adding in the mock changes every token with that lemma and the meter increases.

### Tests

16. - Click, tap, and Enter open the popover with lemma, part of speech, status, and gloss; Escape closes and returns focus; ignored words do not open it.
    - No-gloss state shows the note and the settings link only when settings is available.
    - Adding updates all occurrences immediately, sends exactly one request, rolls back with a message on failure, and cannot double-send.
    - Meter refreshes after an add.
    - Arrow keys move between unknown words only, in both directions, skip added words, and scroll below the sticky header; Tab exits the reader; the no-unknown-words message appears.
    - Learning and known words show their non-action states.
    - Popover stays within a 320 px viewport.

## Out of scope

- Marking a word as known or ignored from the reader (no such action in the roadmap).
- Pronunciation audio, example sentences, dictionary links, or notes.
- Selecting phrases or sentences for translation.
- Practice entry and similar articles (16, later specs).

## Decisions and assumptions

- Word info is fetched on demand rather than shipped with every token, to keep the article response small. If the backend includes glosses in the analysis, the hook can read from it with no UI change.
- Only unknown words are part of arrow navigation, matching the design doc; learning and known words are reachable by pointer or by tabbing out and back.
- One request per lemma on add, with an optimistic page update and rollback.

## Acceptance criteria

- With mocks, a learner can read an article, look up words, add several, and see every occurrence and the meter update, entirely by keyboard or entirely by touch, at 320 px and in both themes.
- Typecheck, lint, and tests pass.
