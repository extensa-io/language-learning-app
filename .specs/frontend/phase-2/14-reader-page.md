# 14 Reader page

Status: ready. Roadmap items: Reader Page (rendering and layout). Word interaction is spec 15; similar articles and delete are spec 16.

Phase: 2, Reviews, reading, practice, and lessons (area B · Read).

## Goal

The screen that defines the product: an article rendered in comfortable reading type with every word marked by how well the learner knows it, and a sticky header showing how much of the text they already know.

## Depends on

- 02 Design system (Literata reading class, tokens), 03 Responsive layout (full-width container variant), 04 API client and mocks.
- 12 Library and add content (cards link here; the placeholder `/learn/:lang/read/:id` route is replaced).

## Background

The backend analyzes each article into tokens with character offsets, lemma identity, and a per-learner word status. The frontend renders text from those offsets and displays statuses; it does no tokenizing, lemmatizing, or status computation. Visual rules come from the design doc's signature feature section.

## In scope

1. **Route.** `/learn/:lang/read/:id`. Requires an enrollment for `:lang`; an unknown or foreign article id shows not-found (same page as an id that does not exist, so nothing about other users' content is revealed). An article still processing shows a short "still getting this ready" state with a link back to the Library; a failed article shows its reason with a link back.
2. **Layout.** Uses the full-width container variant from 03 so the reading column controls its own width: Literata at 18 px base on mobile and 20 px from `lg`, line height 1.6, measure capped at 68ch, centered. Readable at 320 px with no horizontal scrolling.
3. **Sticky header.** Below the app top bar and above the content: a back link to the Library, the article title (truncated, full title accessible), and the **known-words meter**: a progress bar with text such as "96% known". Value comes from the backend. The header stays visible while scrolling and does not cover focused text (scroll padding accounts for its height).
4. **Text rendering.** The article is rendered paragraph by paragraph from the text and token offsets. Text between tokens (spaces, punctuation) is rendered as plain text so copy and paste yields the original article. Offsets are validated against the text; an inconsistent token is rendered as plain text and never crashes the page.
5. **Status styles.** By shape as well as color so they work for color-blind readers, in both themes and meeting contrast requirements:
    - **Unknown:** solid amber underline with a soft amber background.
    - **Learning:** dotted sky underline.
    - **Known:** plain text.
    - **Ignored (and punctuation or numbers):** plain text.
6. **Accessible labels.** Unknown and learning tokens expose their status to assistive technology ("word, unknown"). Known and ignored tokens are plain text with no extra label. A small **How words are marked** help control (popover) in the header explains the styles with samples, and is keyboard accessible.
7. **Source link.** If the article came from a link or feed, the original address is shown as "Read the original" opening in a new tab with `rel="noopener noreferrer"`. Pasted text shows no link.
8. **Performance.** Long articles render without jank: paragraphs are memoized so a status change re-renders only affected tokens, and nothing in the reader depends on the whole article re-rendering. Very long articles are rendered in paragraph chunks as needed; scroll position is preserved on updates.
9. **Loading and errors.** A skeleton of text lines while loading; error state with retry, including `rate_limited` and `network_error`.
10. **Reduced motion.** No animated transitions on status changes when `prefers-reduced-motion` is set.
11. **Reading position.** Not remembered in this spec.

### Data

12. **Schemas (local placeholders):** article detail (id, title, source type and URL, processing status, text, known percentage), tokens (start, end, lemma id, status), reader response as a validated structure. Status enum is the app-wide set (unknown, learning, known, ignored).
13. **Hooks:** `useArticle(id)`. The status of tokens is part of this data so spec 15 can update it.
14. **Mocks:** a short article, a long article (several thousand tokens) for performance, accented text in each of the four languages, a processing article, a failed article, one with a malformed token offset, and an unknown id.

### Tests

15. - Text renders exactly the original characters with tokens in the right places; copying text yields the source.
    - Each status gets its distinct style class and unknown and learning expose their label; known and ignored do not.
    - Header shows title, meter text, and back link; meter has an accessible value.
    - A malformed token renders as plain text without throwing.
    - Processing, failed, not-found, loading, error, and `rate_limited` states.
    - Source link opens with safe attributes and is absent for pasted text; legend popover opens by keyboard.
    - A long fixture renders within a reasonable time budget recorded in the test notes.

## Out of scope

- Word popover, adding words, keyboard navigation among words (15).
- Similar articles, delete, practice entry (16 and later).
- Font size, theme overrides, or line spacing controls for the reader.
- Highlighting, notes, text-to-speech, saved reading position.

## Decisions and assumptions

- Labels are exposed only on unknown and learning tokens; known and ignored are the default and stay plain. This interprets the design doc's labeling rule so screen readers are not flooded with a label on every word. **Confirm if the design doc's "each token" must be literal.**
- The meter value is backend-provided; the frontend never recomputes it from tokens (spec 15 refreshes it after changes).
- The same not-found page serves missing and foreign articles.

## Acceptance criteria

- With mocks, a learner opens an article in each language, sees status styles that are distinguishable without color, and the sticky header and meter behave while scrolling, at 320, 768, and 1440 px in both themes.
- Typecheck, lint, and tests pass.
