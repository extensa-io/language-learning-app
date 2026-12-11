# Phase 3 Content library and reader

Goal: Learners bring in articles through RSS feeds, pasted links, or pasted text; the app analyzes them, ranks them by fit to the learner's frontier, annotates them word by word, looks up words, adds them to reviews, and finds similar articles. Learners manage feeds, add articles by link or text, browse a ranked library, and read articles in the signature reader with word statuses, lookups, and adding words to reviews.

Depends on: Phase 2 released to `main` (lemmatizer endpoint and client, lexicon and glosses, engine status rules, enrollments, learner items).

Ticket branches: `phase/3-<ticket-id>-<topic>` from `phase/3` (lowercase ticket ID, for example `phase/3-p3-001-contracts`).

## Ticket execution

Three developers share one approved backlog under `tickets/phase-3/`, with IDs such as `P3-001`. Any confirmed developer may claim an eligible ticket; one session implements one claimed ticket after separate build-plan approval. Follow AGENTS.md for the authoritative ledger, atomic ticket/resource claims, allowed paths, shared-file coordination, agent pushes/PR creation, human review/merge, and coordinator-owned phase closeout. There are no architectural ownership tracks or blanket platform-before-experience merge rules.

Map every scope item and acceptance criterion below to a ticket or named human checkpoint. Reserve overlapping paths and named shared resources atomically, including `workspace-dependencies` for manifest/lockfile changes. Required dependencies merge first; independent tickets may proceed concurrently. API consumers use schema-validated MSW fixtures but require the real local API before final review. Ticket progress never substitutes for phase completion. Automatic concurrent claiming stays disabled until the approved coordination tooling and private shared ledger are operational.

## Required handoffs

The required contract ticket delivers the schemas below, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference. Obtain human non-author consumer agreement before schema coding and human review/merge before affected API/UI implementation.

API-consuming experience tickets depend on this phase's reviewed contract PR merged into `phase/3` (`feeds.ts`, `articles.ts`, `words.ts`). Pin the merged baseline in dependent tickets. Request contract amendments through a separate reviewed ticket rather than changing schemas silently in implementation.

## In scope

### Platform capabilities

1. Contracts pull request first:
   - `feeds.ts`: `FeedCreate` (url), `Feed` (id, url, title, lastFetchedAt, lastError).
   - `articles.ts`: `ArticleCreate` as a discriminated union (`{ kind: link, url }` or `{ kind: text, title?, text }`), `ArticleListItem` (id, title, source, knownRatio, newLemmaCount, wordCount, createdAt), `ArticleDetail` (id, title, url, text, tokens with status `known | learning | unknown | ignored` and lemma id, knownRatio), `SimilarArticles`.
   - `words.ts`: `WordLookup` (lexemeId, lemma, pos, gloss or null, status), `LearnItemCreate` (lexemeId).
2. SSRF guard `apps/server/src/lib/safe-fetch.ts` per design.md Content pipeline.
3. Ingestion service `ingestArticle(userId, language, input)` per design.md Content pipeline: extraction with Readability and linkedom, normalization, hashing, per-owner dedupe, analysis cache in `articleAnalyses`, article storage with text, and asynchronous Atlas-managed embedding through the `autoEmbed` index (model `voyage-4`). No direct embedding API call or application vector field. Reading succeeds independently of search indexing readiness. Lemmas not in the lexicon are stored in the analysis and treated as `unknown` with a null lexeme id.
4. Env schema addition: `CRON_SECRET`. Hosted automated embedding requires no Voyage API key.
5. Feeds: `GET`, `POST`, `DELETE /api/learn/:lang/feeds` (POST fetches and parses the feed to validate it), `POST /api/learn/:lang/feeds/:id/refresh`, and `GET /api/cron/feeds` (requires `CRON_SECRET`) processing feeds per design.md; `vercel.json` cron entry, hourly.
6. Articles: `POST /api/learn/:lang/articles`, `GET /api/learn/:lang/articles?sort=recommended|recent`, `GET /api/learn/:lang/articles/:id`, `DELETE /api/learn/:lang/articles/:id`. Ranking and `knownRatio` per design.md, computed per request from the analysis and the learner's items.
7. Words: `GET /api/learn/:lang/words/:lexemeId` (gloss through the cache and the gateway), `POST /api/learn/:lang/items` (creates a learner item from a lexeme with `source: article`).
8. Similar: `GET /api/learn/:lang/articles/:id/similar` using the text of the owner-verified source article as the `$vectorSearch` query, pre-filtered on `userId` and `language`, limit 5, excluding the article itself. Contract examples cover empty results while indexing catches up/no matches and typed search-unavailable errors; no query vectors or indexing wait in ingestion.
9. Indexes: `feeds`, `articles`, and the Atlas Vector Search index on `articles.text` (`autoEmbed`, text modality, model `voyage-4`, filter fields `userId` and `language`), applied by migrate.
10. Tests:
    - SSRF guard: rejects loopback, private, link-local, and reserved addresses, non-http schemes, redirects into private ranges, bodies over 2 MB, and slow responses; allows a public fixture server.
    - Readability extraction from HTML fixtures; RSS and Atom parsing from fixtures; malformed feed rejected.
    - Dedupe per owner; the same text from two users shares one analysis but creates two isolated articles.
    - `knownRatio` and token status unit tests, including the baseline, ignored tokens, and lemmas missing from the lexicon.
    - Ranking order for a fixture set around the target band.
    - Isolation with two users across list, detail, delete, feeds, word-adding, and similar search (run with the real autoEmbed index on a verified compatible atlas-local image or an isolated Atlas test database; no mocked search substitute).
    - Cron route rejects requests without the secret; batch limits respected.
    - Ingestion/read succeeds before search readiness; eventual real search returns only owned same-language articles. Search failure produces the reviewed typed unavailable result. Atlas embedding charges are not fabricated as gateway usage.
    - Zod boundary tests for every new contract schema, lemmatizer responses and search results.

### Experience capabilities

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

- Exercises of any kind (Phase 4).
- Practice and exercises (Phase 4).

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/3`, through the API: subscribe to a Spanish feed, paste a link, paste text; the list is ranked; an article's detail shows token statuses; adding a word changes its status on the next read; similar articles return only the caller's articles; the cron run ingests new feed items.
- Ingestion time for a 1,500-word article is recorded in the report.
- On the Vercel preview of `phase/3`, the API preview flow above works entirely through the UI on desktop and Android, and the reader remains readable at 320 px width.
- The phase report is written to `.specs/language-learning-app/reports/phase-3-content-library-and-reader.md` (contents defined in AGENTS.md).
- All required tickets have verified human non-author review and merge evidence, and a person verifies the complete phase preview end to end.
- `STATUS.md` marks the phase `complete` only after the required evidence is recorded.

## Open questions

- Verify current `voyage-4` autoEmbed availability, M10 index/storage limits (storage auto-scaling enabled) and billing; record actual observed costs only where measurable.
- Verify local autoEmbed support; if unavailable, configure an isolated Atlas integration test database. Record ingestion and search-readiness latency separately, without inventing per-user embedding token usage.
- Behavior for sites that block server-side fetching or paywall content; the user can paste the text instead.
