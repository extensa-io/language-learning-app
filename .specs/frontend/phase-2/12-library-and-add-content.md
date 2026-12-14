# 12 Library and add content

Status: ready. Roadmap items: Library Page, URL Ingest Modal.

Phase: 2, Reviews, reading, practice, and lessons (area B · Read).

## Goal

Learners see the articles available to them for a language, ranked and browsable, and can bring in new reading material by pasting a link or text. This is where intermediate and advanced learners spend their time before opening the reader.

## Depends on

- 02 Design system, 03 Responsive layout, 04 API client and mocks.
- 06 Onboarding and Today, 11 Language switcher (active language, language-scoped navigation).

## Background

Articles come from three sources: RSS feeds (spec 13), pasted links, and pasted text. The backend fetches and analyzes content, ranks it for the learner, and reports per-article numbers: how much of the text the learner already knows, how many new words it has, and its length. The frontend displays and submits; it computes none of these values and does no ranking.

## In scope

### Library page (`/learn/:lang/library`)

1. **Route guard.** Requires an enrollment for `:lang`; otherwise not-found. Library becomes an available navigation item (language-scoped, 11).
2. **Tabs.** **Recommended** and **Recent**, each with its own URL state (search parameter) so the choice survives reload and links. Recommended shows the backend's ranked results as given. Recent shows articles newest first.
3. **Recommended helper text.** One short line under the tab explaining that these are picked for the learner's level, in the app's tone.
4. **Article card.** Shows: title, a source icon with an accessible label (feed, link, or text), a **known-percentage pill** (text such as "92% known", neutral tint, no good or bad coloring since the right difficulty is a range), the **new-word count**, and the **word count**. The whole card is one link to the reader at `/learn/:lang/read/:id` (a placeholder page until the reader spec). Cards are keyboard focusable with visible focus.
5. **Processing and failed cards.** An article still being analyzed shows a "Processing" state with a progress indicator and is not openable. An article that failed shows a plain explanation of the reason (for example the page could not be read) and a **Remove** action. This is the only place cards have an action; deleting a ready article happens in the reader.
6. **Automatic updates.** While any article on screen is processing, the list refreshes on a short interval and stops when none are processing; a processing card turns into a normal card when ready, announced politely to screen readers.
7. **Paging.** Recent loads in pages using the backend's cursor with a **Load more** button (no infinite scroll). The button shows a loading state and disappears at the end. Recommended shows what the backend returns and has no paging.
8. **Empty states.** A language with no articles shows a warm, inviting message and an **Add content** button. Recommended with no results (but articles exist) explains that nothing matches yet and suggests adding content.
9. **Loading and errors.** Skeleton cards; an error state with retry, including `rate_limited` and `network_error`.
10. **Titles.** The backend always provides a title (derived when the learner gave none). The frontend shows "Untitled" only if a title is missing.
11. **Layout.** Cards stack on mobile and flow into a grid from `md`; titles truncate after two lines with the full title available to assistive technology.

### Add content dialog

12. **Entry point.** An **Add content** button in the Library header and in the empty state only.
13. **Dialog.** Design system dialog with two modes via tabs: **Paste a link** and **Paste text**. Focus is trapped, Escape closes, focus returns to the button, and the dialog works at 320 px.
14. **Link mode.** A URL field. The only client rules come from the local schema: required and a well-formed http or https URL. Everything else (blocked addresses, unreachable pages, unsupported content) is decided by the backend and shown from its typed errors.
15. **Text mode.** A text area and an optional title field. Client rules: required and non-empty after trimming. Length limits and "too short" or "too long" judgments belong to the backend; its typed errors are shown beside the field. A live character count may be shown if the backend exposes its limits through the schema, otherwise none.
16. **Submitting.** On submit the button shows a pending state and cannot be double-submitted. On success the dialog closes, a toast confirms ("Added. We're getting it ready."), the Recent tab becomes active, and the new article appears at the top in the Processing state (see item 5).
17. **Errors.** Typed errors map to friendly, specific messages kept inside the dialog (dialog stays open and input is preserved): the page could not be fetched or is not allowed, the content is too short, the content is too long, an unsupported or unreadable page, a duplicate link, `rate_limited`, and `network_error`. A duplicate link shows a message with **Open existing article**. Messages never expose server internals and never blame the learner.
18. **Language.** Content is added to the active library's language; the dialog states which language it is adding to.

### Data

19. **Schemas (local placeholders, per 04):** article summary (id, title, source type, status of processing, failure reason, known percentage, new-word count, word count, created date), library list with cursor, add-content request (link or text, optional title), and add-content typed errors.
20. **Hooks:** `useRecommendedArticles(lang)`, `useRecentArticles(lang)` (paged, cursor-based), `useAddContent`, `useRemoveArticle`. Adding invalidates both lists; polling is driven by the presence of processing items.
21. **Mock handlers and fixtures:** a library with a mix of sources and difficulty, an empty library, a long list for paging, processing and failed items; a stateful mock where a newly added link or text becomes Processing and turns Ready after a short delay, with magic inputs that trigger each typed error (for example a link on a blocked host, very short text, very long text, duplicate link). Simulated conditions from 04 apply.

### Tests

22. - Both tabs render from fixtures, with tab choice kept in the URL; cards show source icon label, known pill, new-word count, and word count; card links go to the reader route.
    - Empty library and empty recommended render their messages and the Add content button.
    - Processing card shows the processing state, polls until ready, then becomes a normal card; the list stops polling when nothing is processing; failed card shows its reason and Remove works.
    - Load more appends the next page and disappears at the end.
    - Add content: link mode and text mode validation (client rules only), successful add closes the dialog, switches to Recent, and shows the new item as processing.
    - Each typed error appears inside the dialog with input preserved; the duplicate link error links to the existing article; double submission is blocked.
    - Dialog focus trap, Escape, focus return, and the language label.
    - Loading, error with retry, and `rate_limited`; non-enrolled language shows not-found.

## Out of scope

- Feeds management (spec 13).
- The reader (later spec) and deleting ready articles (reader).
- Search, filtering, and sorting controls beyond the two tabs.
- Bulk actions, tags, folders, or favorites.
- Uploading files.
- Browser extension or share-sheet ingestion.

## Conventions

- All numbers and ranking come from the backend; the frontend only formats them.
- No full article text is logged or stored by the frontend beyond the dialog's in-memory input.
- Semantic tokens and design system components only; warm copy per the design doc.

## Acceptance criteria

- With mocks, a learner can browse both tabs, load more, add a link and pasted text, watch each become ready, and see every typed error handled without losing their input.
- Pill, counts, and icons are legible and not color-dependent in both themes; the library is usable at 320 px with no horizontal scrolling.
- Everything in the dialog and the card list is operable by keyboard.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: the known pill is neutral text only; the backend provides titles; adding content switches the learner to the Recent tab.
