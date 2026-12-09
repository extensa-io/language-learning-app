# Phase 3a Content ingestion

Goal: Learners bring in articles through RSS feeds, pasted links, or pasted text; the app analyzes them, ranks them by fit to the learner's frontier, annotates them word by word, looks up words, adds them to reviews, and finds similar articles.

Depends on: Phase 2 released to `main` (lemmatizer endpoint and client, lexicon and glosses, engine status rules, enrollments, learner items).

Track: A (platform). Ticket branches `phase/3a-<ticket-id>-<topic>` from `phase/3`.

## Ticket execution

Three developers share tracks A/B through approved tickets under `tickets/phase-3/`. Follow AGENTS.md's ticket planning, ownership, contract-design/review gates, and coordinator-owned closeout. The first ticket delivers the contracts below, boundary tests, schema-validated fixtures, and agreed endpoint behavior reference; obtain consumer agreement before schema coding and review/merge before API/UI implementation. Split remaining work into dependency-linked, non-overlapping owned tickets. Map every acceptance criterion to a ticket or named human checkpoint; ticket progress never substitutes for track completion.

## In scope

1. Contracts pull request first:
   - `feeds.ts`: `FeedCreate` (url), `Feed` (id, url, title, lastFetchedAt, lastError).
   - `articles.ts`: `ArticleCreate` as a discriminated union (`{ kind: link, url }` or `{ kind: text, title?, text }`), `ArticleListItem` (id, title, source, knownRatio, newLemmaCount, wordCount, createdAt), `ArticleDetail` (id, title, url, text, tokens with status `known | learning | unknown | ignored` and lemma id, knownRatio), `SimilarArticles`.
   - `words.ts`: `WordLookup` (lexemeId, lemma, pos, gloss or null, status), `LearnItemCreate` (lexemeId).
2. SSRF guard `apps/server/src/lib/safe-fetch.ts` per design.md Content pipeline.
3. Ingestion service `ingestArticle(userId, language, input)` per design.md Content pipeline: extraction with Readability and linkedom, normalization, hashing, per-owner dedupe, analysis cache in `articleAnalyses`, embedding through the gateway `embed` task with the Voyage app key, and article storage. Lemmas not in the lexicon are stored in the analysis and treated as `unknown` with a null lexeme id.
4. Env schema additions: `VOYAGE_API_KEY`, `CRON_SECRET`.
5. Feeds: `GET`, `POST`, `DELETE /api/learn/:lang/feeds` (POST fetches and parses the feed to validate it), `POST /api/learn/:lang/feeds/:id/refresh`, and `GET /api/cron/feeds` (requires `CRON_SECRET`) processing feeds per design.md; `vercel.json` cron entry, hourly.
6. Articles: `POST /api/learn/:lang/articles`, `GET /api/learn/:lang/articles?sort=recommended|recent`, `GET /api/learn/:lang/articles/:id`, `DELETE /api/learn/:lang/articles/:id`. Ranking and `knownRatio` per design.md, computed per request from the analysis and the learner's items.
7. Words: `GET /api/learn/:lang/words/:lexemeId` (gloss through the cache and the gateway), `POST /api/learn/:lang/items` (creates a learner item from a lexeme with `source: article`).
8. Similar: `GET /api/learn/:lang/articles/:id/similar` with `$vectorSearch` pre-filtered on `userId` and `language`, limit 5, excluding the article itself.
9. Indexes: `feeds`, `articles`, and the Atlas Vector Search index on `articles.embedding` (dimensions from the chosen Voyage model, cosine similarity, filter fields `userId` and `language`), applied by migrate.
10. Tests:
    - SSRF guard: rejects loopback, private, link-local, and reserved addresses, non-http schemes, redirects into private ranges, bodies over 2 MB, and slow responses; allows a public fixture server.
    - Readability extraction from HTML fixtures; RSS and Atom parsing from fixtures; malformed feed rejected.
    - Dedupe per owner; the same text from two users shares one analysis but creates two isolated articles.
    - `knownRatio` and token status unit tests, including the baseline, ignored tokens, and lemmas missing from the lexicon.
    - Ranking order for a fixture set around the target band.
    - Isolation with two users across list, detail, delete, feeds, word-adding, and similar search (run against atlas-local with the vector index).
    - Cron route rejects requests without the secret; batch limits respected.
    - Embedding usage recorded with `keySource: app`.
    - Zod boundary tests for every new contract schema and for lemmatizer and embedding responses.

## Out of scope

- Exercises of any kind (Phase 4a).
- Any screen (Phase 3b).

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/3`, through the API: subscribe to a Spanish feed, paste a link, paste text; the list is ranked; an article's detail shows token statuses; adding a word changes its status on the next read; similar articles return only the caller's articles; the cron run ingests new feed items.
- Ingestion time for a 1,500-word article is recorded in the report.
- The phase report is written to `.specs/language-learning-app/reports/phase-3a-content-ingestion.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.

## Open questions

- Voyage model and embedding dimensions; record the choice and cost per article.
- Atlas M0 search index limits for the vector index; record what the cluster allows.
- Behavior for sites that block server-side fetching or paywall content; the user can paste the text instead.
