# Phase 3b Library and reader

Goal: Learners manage feeds, add articles by link or text, browse a ranked library, and read articles in the signature reader with word statuses, lookups, and adding words to reviews.

Depends on: Phase 2b complete; Phase 3a contracts pull request merged into `phase/3` (`feeds.ts`, `articles.ts`, `words.ts`).

Track: B (experience). Ticket branches `phase/3b-<ticket-id>-<topic>` from `phase/3`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-3/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. Participate in consumer contract agreement before schema coding; implementation tickets depend on the reviewed contract merge and pin its commit. Use schema-validated fixtures with MSW; request amendments through separate Track A contract tickets. Coordinate root lockfile changes through linked Track A tooling tickets. API-consuming tickets require real-local-API verification before final review. Map all acceptance criteria to tickets or named human checkpoints; ticket progress never substitutes for track completion.

## In scope

1. Library `/learn/:lang/library`: tabs Recommended and Recent; cards with title, source icon (feed, link, text), a known-percentage pill, new-word count, and word count; empty state that invites adding content.
2. Add content dialog: Paste a link or Paste text (title optional), with validation from the contracts schema, a processing state, and typed error messages (fetch blocked, too short, too long).
3. Feeds `/learn/:lang/feeds`: add by URL, list with last fetch and last error, refresh now, remove with confirmation.
4. Reader `/learn/:lang/read/:id`, implemented exactly as design.md Signature feature UI: Literata text from token offsets, status styles by shape and color, accessible labels, sticky header with the known-words meter, popover with lemma, part of speech, gloss (or unavailable state), and "Add to my reviews" that updates every occurrence of the lemma immediately; arrow-key navigation between unknown words; similar articles at the end; delete article.
5. Navigation gains Library.
6. Tests (MSW):
   - Library renders both sorts, the empty state, and the pills from fixtures.
   - Add-content validation and each typed error.
   - Feeds add, error display, refresh, and remove.
   - Reader: each status renders a distinct class and label; the popover opens by click and by keyboard; adding a word updates all occurrences and sends one request; the unavailable-gloss state; similar list renders.

## Out of scope

- Practice and exercises (Phase 4b).
- Files outside `apps/web/`.

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/3`, the Phase 3a flow works entirely through the UI on desktop and Android, and the reader remains readable at 320 px width.
- The phase report is written to `.specs/language-learning-app/reports/phase-3b-library-and-reader.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.
