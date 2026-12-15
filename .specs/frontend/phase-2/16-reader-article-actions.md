# 16 Reader article actions: similar articles and delete

Status: ready. Roadmap item: Similar Articles and Delete.

Phase: 2, Reviews, reading, practice, and lessons (area B · Read).

## Goal

When a learner finishes an article they can find something similar to read next, and they can delete an article they no longer want.

## Depends on

- 12 Library (article card), 14 Reader page, 15 Reader word interaction.

## In scope

1. **Similar articles.** A section at the end of the article titled "More like this". Shows up to the number the backend returns (cards from the Library, 12, reused unchanged: source icon, known pill, new-word count, word count). Cards link to the reader. If there are none, the section is omitted rather than shown empty. A loading skeleton and a quiet failure (a short retry link; it never blocks reading) cover the rest. The list loads after the article and does not delay first paint.
2. **Delete.** An overflow menu in the reader header with **Delete article** (and room for later actions). Choosing it opens a confirmation dialog naming the article, stating it will be removed from the learner's library and cannot be undone, with a **Delete** and a **Cancel** button (focus starts on Cancel). Confirming shows a pending state, deletes, navigates to the Library, and shows a toast. Errors keep the dialog open with a message; `rate_limited` and `network_error` have friendly messages.
3. **What deletion does not do.** Words already added to reviews stay in reviews. The dialog says so in one sentence (assumption below).
4. **Reserved slot.** Space at the end of the article for the Practice this article action (a later spec) so the section order is final: article, practice slot, similar articles.
5. **Library freshness.** After deletion both library lists no longer show the article; a deleted article's reader URL shows not-found.
6. **Accessibility.** Menu and dialog are keyboard operable with focus return; the similar section is a labelled region with a list.

### Data

7. **Schemas (local placeholders):** similar articles response (list of article summaries), delete result.
8. **Hooks:** `useSimilarArticles(id)`, `useDeleteArticle` (invalidates library lists and feed counts).
9. **Mocks:** with similar articles, none, failing; delete success and failure; deleted articles become not-found.

### Tests

10. - Similar section renders cards that navigate; omitted when empty; a failure does not break the reader.
    - Delete menu opens the dialog with focus on Cancel; confirming deletes and navigates to the Library with a toast; the library no longer lists it; cancel does nothing; errors keep the dialog open.
    - Visiting the deleted article's URL shows not-found.

## Out of scope

- Practice this article (exercise specs).
- Bulk delete, undo, archiving, sharing.
- Editing an article's title or text.

## Decisions and assumptions

- Cards are the same component as the Library, so changes there carry over.
- Deleting does not remove review items created from the article. **Assumption to confirm with the backend**; only the confirmation sentence changes if it does.
- No undo; a confirmation dialog protects against mistakes.

## Acceptance criteria

- With mocks, a learner finishes an article, jumps to a similar one, and deletes an article, ending on the Library without it, by keyboard and by touch.
- Typecheck, lint, and tests pass.
