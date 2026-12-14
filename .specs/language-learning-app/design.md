# Parlot Design

This document locks the design decisions every phase leans on: architecture, data model conventions, the learning engine rules, the AI gateway, the content pipeline, and the visual identity. It is a reference point that keeps work coherent across phases and across all phase tickets; it is not a deliverable and has no acceptance criteria. Phase specs own scope. Changes to the Locked decisions section require a deliberate revision of this file.

## Goals and non-goals

**Goals.** One learning engine serving beginners (generated curriculum) and intermediate to advanced learners (real articles). Four launch languages in European variants: French (`fr-FR`), Spanish (`es-ES`), Italian (`it-IT`), Portuguese (`pt-PT`). Languages are added as data, never code. AI-generated exercises, AI grading with explanations, and validation of everything generated. A hybrid cost model: a shared Bedrock key for users the admin enables, bring-your-own-key for everyone else. Switchable gamification. Admin user and usage management. Deployable on Vercel with Atlas, running and releasable after every phase.

**Non-goals for this build.** Open self-service signup, email sending, and abuse controls beyond basic rate limits (accounts are created by admin invite). Listening (text-to-speech) and speaking. Offline use. UI languages other than English, and glosses in languages other than English. Native mobile apps. Payments. Additional languages beyond the four. Each is on the post-hackathon roadmap, and the design must allow it without a schema rewrite.

## Roadmap

| Phase | Platform scope | Experience scope | Depends on |
|---|---|---|---|
| 0 | Platform foundations: workspace, check gate, CI, Vercel and Atlas pipeline, health endpoints | App shell: web app, design system, layout, PWA install, health view | none |
| 1 | Accounts, admin API, encrypted user keys, model gateway with usage metering | Auth screens, settings with API keys, admin users and usage screens | 0 |
| 2 | Language registry, lemmatizer, lexicon, FSRS engine, placement, review queue | Enrollment, placement flow, flashcard reviews, progress | 1 |
| 3 | Content ingestion (feeds, links, text), analysis, ranking, word lookup, similar articles | Library, add-content flows, feeds, reader (signature UI) | 2 |
| 4 | Exercise generation, validation pipeline, grading, in-context reviews | Exercise player, feedback, in-context review mode | 3 |
| 5 | Curriculum, lessons, beginner path, gamification engine | Path map, lesson player, gamification UI, admin curriculum | 4 |
| 6 | Hardening: rate limits, index review, invariant audit, demo seed | Polish: states, accessibility, responsive QA, performance | 5 |

Hackathon calendar: Phase 0 on December 10, Phase 1 on December 11, Phase 2 on December 12, Phase 3 on December 13, Phase 4 on December 14, Phase 5 on December 15, Phase 6 on December 16, code freeze and demo on December 17.

## Architecture

One Vercel project serves three things from one origin. The React PWA is built by Vite and served as static files, with an SPA fallback to `index.html`. The Fastify API runs as a Node.js function through `api/index.ts`, which builds the app once per instance and hands each request to it. The lemmatizer runs as a Python function at `/api/lemmatize`, called only by server-side ingestion code, never by the browser. `vercel.json` routes `/api/lemmatize` to the Python function, other `/api/*` paths to the Fastify adapter, and everything else to the SPA. Region `iad1`, with Atlas in AWS us-east-1.

The Fastify app is built by a factory `buildApp(deps)` that receives its dependencies (db, gateway, lemmatizer client, clock), so tests inject a real test database and a fake clock while provider adapters can be stubbed at the HTTP boundary. Locally, `pnpm dev` runs the API with `listen` on port 3001, the lemmatizer with uvicorn on port 8001, and Vite on port 5173 with a proxy for `/api`.

The `MongoClient` is created once per function instance at module scope with a small pool (`maxPoolSize` 10). Indexes are applied only by `pnpm db:migrate`.

Request flow: browser to Fastify route; route validates input with a contracts schema; route resolves the session (user id, role, token version) and calls a service in `apps/server/src/services/`; services call repositories in `packages/db` (which require `userId` for user-owned collections), pure logic in `packages/engine`, and the gateway in `packages/ai`; routes return contract-shaped responses or typed error results.

## Error and result conventions

`packages/contracts/src/result.ts` defines `Result<T, E>` as `{ ok: true, value: T } | { ok: false, error: E }`, with error codes as a Zod enum: `validation_error`, `not_found`, `forbidden`, `unauthenticated`, `conflict`, `needs_api_key`, `budget_exceeded`, `provider_error`, `rate_limited`. Routes map error codes to HTTP statuses in one place. `AppError` carries a user-safe message and an internal cause that is logged (redacted) but never serialized.

## Data model conventions

`_id` is an ObjectId unless stated. Every document has `createdAt`; mutable documents have `updatedAt`. The owner field is always `userId`. Repositories for user-owned collections take `userId` as their first argument. Language codes are BCP 47 with region (`pt-PT`). Lemma identity is `(language, lemma, pos)` with spaCy universal POS tags.

| Collection | Key fields | Indexes |
|---|---|---|
| `users` | `email` (lowercase), `displayName`, `passwordHash`, `role`, `status` (`active`, `disabled`), `tokenVersion`, `timezone`, `sharedKey { enabled, monthlyBudgetUsd }` | unique `email` |
| `invites` | `email`, `tokenHash` (sha256), `role`, `invitedBy`, `expiresAt`, `usedAt` | unique `tokenHash`; TTL on `expiresAt` |
| `apiKeys` | `userId`, `provider` (`openai`, `anthropic`), `encryptedKey` (BinData subtype 6), `last4` | unique `{ userId, provider }` |
| `encryption.__keyVault` | CSFLE data keys, key alt name `byok` | unique `keyAltNames` (partial) |
| `languages` | `_id` (`pt-PT`), `name`, `nativeName`, `spacyModel`, `variantRules[]`, `enabled` | none |
| `lexemes` | `language`, `lemma`, `pos`, `rank`, `cefrBand`, `glosses.en { text, model, generatedAt }` | unique `{ language, lemma, pos }`; `{ language, rank }` |
| `enrollments` | `userId`, `language`, `level`, `path` (`beginner`, `reader`), `baselineRank`, `dailyNewLimit`, `placementCompletedAt`, `gamification { enabled, xp, todayXp, streak { current, longest, lastActiveDay, freezes } }` | unique `{ userId, language }` |
| `learnerItems` | `userId`, `language`, `kind` (`lexeme`, `grammar`), `itemId`, `source` (`placement`, `article`, `lesson`, `review`), `fsrs` (ts-fsrs card state incl. `due`) | unique `{ userId, kind, itemId }`; `{ userId, language, fsrs.due }` |
| `reviews` | time-series, `timeField: ts`, `metaField: meta { userId, language }`, `itemId`, `kind`, `rating`, `verdict`, `exerciseType`, `latencyMs` | `{ meta.userId, ts }` |
| `feeds` | `userId`, `language`, `url`, `title`, `lastFetchedAt`, `lastError` | unique `{ userId, url }`; `{ lastFetchedAt }` |
| `articles` | `userId`, `language`, `source` (`feed`, `link`, `text`), `url`, `title`, `text`, `contentHash`, `analysisId`, `feedId` | unique `{ userId, contentHash }`; `{ userId, language, createdAt }`; automated-embedding vector index on `text` (`autoEmbed`, model `voyage-4`) with filter fields `userId`, `language` |
| `articleAnalyses` | `_id` = `contentHash`, `language`, `tokens[] { start, end, lemma, pos, isAlpha }`, `sentences[] { start, end }`, `lemmaCounts`, `wordCount` | none beyond `_id` |
| `exercises` | `userId`, `language`, `origin { type, refId }`, `type`, `targetItemIds[]`, `payload`, `answerKey`, `validation { status, issues[] }`, `model`, `usedCount` | `{ userId, origin.type, origin.refId }` |
| `curricula` | `language`, `version`, `status` (`draft`, `published`, `archived`), `units[] { unitId, cefr, order, title, canDo[], vocabulary[] }` | unique `{ language, version }` |
| `grammarPoints` | `language`, `curriculumVersion`, `unitId`, `title`, `explanation`, `prerequisites[]` | `{ language, curriculumVersion }` |
| `lessons` | `language`, `unitId`, `curriculumVersion`, `dialogue[]`, `reader`, `exercises[]`, `validation` | unique `{ language, unitId, curriculumVersion }` |
| `lessonProgress` | `userId`, `language`, `unitId`, `curriculumVersion`, `completedAt`, `score` | unique `{ userId, language, unitId, curriculumVersion }` |
| `usage` | time-series, `timeField: ts`, `metaField: meta { userId, provider, model, feature, keySource }`, `inputTokens`, `outputTokens`, `costUsd` | `{ meta.userId, ts }` |

`keySource` is `byok` or `shared` for direct gateway calls. Atlas Automated Embedding charges are billed to the Atlas account separately, not attributed as measured per-user gateway usage.

## Learning engine rules

**Frontier and known status.** A lemma's status for a learner is `known` if its learner item's FSRS retrievability is at least 0.85, `learning` if the item exists below that, and `unknown` otherwise, except that lemmas with `rank <= enrollment.baselineRank` and no item count as `known`. Proper nouns, numbers, punctuation, and symbols are `ignored` and excluded from ratios.

**Placement.** A yes/no word test in bands by rank: A1 (rank 1 to 1,000), A2 (1,001 to 2,000), B1 (2,001 to 4,000), B2 (4,001 to 8,000), C1 (8,001 to 16,000), C2 (above 16,000). Each batch shows 10 lemmas sampled from the next band. The test stops when a band's known rate drops below 60 percent or after C2. `level` is the last band with a known rate of at least 60 percent, `baselineRank` is that band's upper bound, and words marked known in higher bands become learner items rated `good`. `path` is `beginner` for A1 and A2, otherwise `reader`.

**Scheduling.** ts-fsrs with default parameters. The review queue returns due items ordered by `due`, then up to `dailyNewLimit` (default 10) new lexemes: the lowest-rank lemmas above `baselineRank` without an item. Self-rated flashcards use Again, Hard, Good, Easy.

**Verdict to rating table** (in `packages/engine`): `correct` maps to `good`, `minor_error` to `hard`, `wrong` to `again`. `easy` is only self-rated.

**Comprehensible input.** An article's `knownRatio` is known tokens over non-ignored tokens. Ranking favors articles closest to 0.965 (the 0.95 to 0.98 target), with recency as the tiebreak.

## Model gateway

`packages/ai` exposes `createGateway(deps)` with typed task functions: `gloss`, `generateExercises`, `validateExercise`, `grade`, `generateCurriculum`, `generateLesson`, and `ping`. Each task has a Zod output schema, a versioned prompt module in `packages/ai/src/prompts/`, and a model per provider set in `packages/ai/src/models.ts` (chosen at implementation time from live docs, recorded in the phase report). Structured outputs use the AI SDK's object generation with the task schema.

Key resolution for a chat-model task: if the user has a key for the task's preferred provider, use it (`byok`); otherwise, if `sharedKey.enabled` and the current calendar month's `shared` spend is under `monthlyBudgetUsd`, use Bedrock (`shared`); otherwise return `needs_api_key` or `budget_exceeded` without calling a provider. BYOK provider preference order: OpenAI, then Anthropic. There is no gateway embedding task or application Voyage key. Atlas generates document/query embeddings through its search index. Every direct gateway call writes a `usage` event with token counts from the provider response and an estimated cost from `packages/ai/src/pricing.ts`.

Content generated for shared collections (glosses, lessons, curricula) is billed to the requesting user's key source and then cached for everyone.

## Validation pipeline

Every generated exercise passes, in order: its Zod schema; deterministic checks per type (a cloze has exactly one blank and its answer lemmatizes to the target lemma; a multiple-choice question has four distinct options and exactly one correct; a word-order answer uses exactly the given tokens); the variant check (no lemma or phrase from the language's `variantRules` forbidden list); then the model validator task, which returns `{ valid, issues[] }`. A failure triggers one regeneration, then the item is dropped. Lessons additionally require at least 95 percent of their content lemmas to come from the allowed vocabulary.

## Variant rules seed

Each language document carries `variantRules`, a list of `{ forbidden, preferred, note }`. Seed lists, to be reviewed by native speakers:

- `pt-PT`: ônibus to autocarro, trem to comboio, celular to telemóvel, geladeira to frigorífico, banheiro to casa de banho, café da manhã to pequeno-almoço, gerund progressive ("estou fazendo") to "estou a fazer", "a gente" in formal register flagged.
- `es-ES`: computadora to ordenador, carro to coche, celular to móvil, jugo to zumo, manejar (to drive) to conducir, "ustedes" as informal plural flagged in favor of "vosotros".
- `fr-FR`: char (car) to voiture, courriel to e-mail, magasiner to faire du shopping, fin de semaine to week-end, "présentement" flagged.
- `it-IT`: none at launch beyond the validator prompt's instruction to use standard Italian.

The validator prompt also instructs the model to flag non-European spelling, vocabulary, and grammar for the language's variant.

## Content pipeline

Input arrives as a feed item, a pasted link, or pasted text (200 to 50,000 characters). Links and feed items are fetched through the SSRF guard (`apps/server/src/lib/safe-fetch.ts`: http and https only, DNS resolution checked against private, loopback, link-local, and reserved ranges on every redirect hop, maximum 5 redirects, 2 MB body, 10 second timeout) and extracted with Readability. Text is normalized (Unicode NFC, collapsed whitespace), hashed (sha256) for `contentHash`, deduplicated per owner, analyzed through the lemmatizer (or reused from `articleAnalyses`), and stored with its text. Atlas asynchronously generates and maintains embeddings from the `text` field using an `autoEmbed` vector index with `voyage-4`; no embedding array is stored in the application article document. Feeds are polled hourly by Vercel Cron (`/api/cron/feeds`), at most 20 feeds per run and 5 new items per feed.

## Automated embedding and similar articles

Use Atlas Automated Embedding with `voyage-4` on `articles.text`. The app runs on a dedicated M10 cluster; Automated Embedding on M10+ requires storage auto-scaling to be enabled. Index definitions remain in `packages/db/src/indexes.ts` and are applied by `pnpm db:migrate`, never at request time. Include `userId` and `language` filter fields. For similar articles, first load the source article through the owner-filtered repository, then pass its text as the `$vectorSearch` query with ownership/language prefilters; exclude the source article and return up to five others. Validate search results with Zod. Do not send a query vector or retrieve Atlas's internal embedding collection.

Index-time embedding is asynchronous. Ingestion succeeds once extraction, analysis and article persistence succeed; reading and review features do not wait for embedding. The similar endpoint may return an empty list while indexing catches up or no matches exist, and a typed user-safe unavailable result for search-service failures. The reviewed contract/fixtures must cover these behaviors; do not promise immediate search availability or add background polling infrastructure. Record article-ingestion latency separately from observed search-readiness latency.

Atlas billing covers document and query embeddings; direct gateway spend reports/shared-key budgets exclude these charges and must be labelled accordingly. Do not invent per-user token/cost measurements. No `VOYAGE_API_KEY` is required by the hosted app. Verify current supported models, billing and limits during Phase 3 delivery. For local integration, verify the exact atlas-local image's autoEmbed support; if unavailable, use a dedicated isolated Atlas test database for real automated-embedding/isolation tests. Local/self-managed deployments may need Voyage credentials configured for their search process; do not silently add them to the application env schema or implement a manual-embedding fallback.

## Curriculum model

Curricula cover A1 and A2, 12 to 16 units per language, generated by an admin with the strongest configured model, stored as `draft`, and visible to learners only once `published`. Each unit has CEFR can-do statements, a vocabulary list of lemmas that must exist in `lexemes`, and grammar points with prerequisite links. A unit is available when every prerequisite grammar point (resolved transitively with `$graphLookup` over `grammarPoints.prerequisites`) belongs to a completed unit. The prerequisite graph must be acyclic. Lessons are generated on first request per unit and version and shared by all learners, constrained to the vocabulary of the unit and all earlier units.

## Gamification rules

Computed in `packages/engine/src/gamification.ts`, always accrued, displayed only when `gamification.enabled`. XP: self-rated or graded review `good` or `easy` 10, `hard` 5, `again` 2; correct exercise 10; completed lesson 50. A day counts toward the streak when it has at least 1 XP, in the user's timezone. One freeze is earned per 7 consecutive days, maximum 2, and a freeze is consumed automatically to cover a single missed day. Level is `floor(sqrt(xp / 50)) + 1`.

## Visual identity

**Tone.** Warm, direct, and encouraging, never guilt-tripping. "Welcome back" rather than "You lost your streak." Explanations read like a patient tutor, in plain English. The app's official name is "Parlot". Its display name comes from one constant, `APP_NAME`, set to "Parlot".

**Color.** Defined as CSS variables in `apps/web/src/styles/tokens.css`, with light and dark values. Primary: parrot green (light `#1F9D55`, dark `#3CCB7F`). Accent: sunflower (`#F2B705`). Danger: coral (`#E5533D`). Info and learning tint: sky (`#3B82F6` at low opacity). Neutrals: slate scale. Text contrast meets WCAG AA in both themes.

**Typography.** Inter for interface text. Literata for reading content and exercise sentences, at 18 px base on mobile and 20 px on desktop, line height 1.6, measure capped at 68ch. Both fonts cover the accented Latin characters of all four languages.

**Motion.** Transitions of 150 to 200 ms with ease-out. Celebration effects (XP gain, streak increase, level up) only when gamification is on. Everything respects `prefers-reduced-motion`.

**Mascot.** An original parrot named Lorito, drawn as a simple geometric SVG that must not resemble any existing character, shown only when gamification is on.

## Components and responsive strategy

shadcn/ui components generated into `apps/web/src/components/ui/`, styled by the tokens. Icons from lucide-react. Forms with react-hook-form and the contracts schemas. Server state through TanStack Query with query keys per resource; no global client state library. Mobile first with Tailwind default breakpoints (`sm` 640, `md` 768, `lg` 1024, `xl` 1280). Below `lg` (including tablet widths), a bottom tab bar (Today, Learn, Library, Settings, plus Admin for admins). From `lg`, a left sidebar. Touch targets at least 44 px. The PWA manifest makes the app installable on Android; the service worker caches only the app shell, never API data.

## Signature feature UI

The reader is the screen that defines the product. Article text renders in Literata, tokenized by the analysis offsets. Unknown words carry a solid amber underline with a soft amber background; learning words carry a dotted sky underline; known words are plain; ignored tokens are plain. The two styles differ in shape as well as color, so they stay distinguishable for color-blind users, and each token has an accessible label with its status. A sticky header shows the title and a known-words meter ("96% known"). Tapping or clicking a word opens a popover with the lemma, part of speech, English gloss, and an "Add to my reviews" action that updates every occurrence of that lemma on the page immediately. Keyboard users move between unknown words with arrow keys and open the popover with Enter. Below the text: "Practice this article" (from Phase 4) and similar articles.

## Anti-patterns to avoid

- Letting a model compute schedules, ratings, ratios, or any number the engine can compute deterministically.
- Calling a model API directly outside the gateway or without recording usage; Atlas-managed embedding is the explicit exception, not a second direct provider client.
- Showing or storing generated content that has not passed validation.
- Trusting client-side role checks, or reading `userId` from request input.
- Writing user content into shared collections, or putting `userId` into them.
- Creating indexes at request time, or opening a new `MongoClient` per request.
- Mocking MongoDB in data-layer tests.
- Hand-rolling FSRS instead of using ts-fsrs.
- Guilt-trip copy, dark patterns, or notifications designed to manipulate.
- Pulling roadmap features (listening, speaking, open signup, offline) into any phase.
- Letting generated Portuguese drift to Brazilian, or Spanish and French to American variants.

## Locked decisions

1. Monorepo: TypeScript strict, pnpm workspaces, layout as in AGENTS.md.
2. One Vercel project: static Vite PWA, Fastify through `api/index.ts`, Python lemmatizer at `/api/lemmatize`; region `iad1`; Atlas in AWS us-east-1.
3. MongoDB Atlas for all data; atlas-local Docker for development and tests.
4. Accounts by admin invite only; email and password with argon2id; session as a signed JWT in an httpOnly, Secure, SameSite=Lax cookie, 7-day expiry, carrying user id, role, and token version; Origin check on state-changing requests.
5. Hybrid model access: shared Bedrock key for admin-enabled users within a monthly budget; BYOK for OpenAI and Anthropic, preferred over the shared key when present; Atlas Automated Embedding with `voyage-4` for article similarity, billed separately to Atlas without an application Voyage key.
6. BYOK keys encrypted with explicit client-side field level encryption using a local master key from the environment.
7. Lemmatization through spaCy small pipelines in a Python function; lexicon from wordfreq frequencies lemmatized with spaCy, top 20,000 lemmas per language, CEFR bands by rank thresholds.
8. Scheduling with ts-fsrs; the verdict to rating table above.
9. Placement by banded yes/no word test with a baseline rank instead of bulk item creation.
10. Content from RSS feeds, pasted links, and pasted text, through the SSRF guard and Readability.
11. Curriculum A1 to A2, admin-generated and published, prerequisites resolved with `$graphLookup`; lessons shared and cached per unit and version.
12. Every generated item goes through the validation pipeline, including the variant check.
13. UI and glosses in English only.
14. Gamification always accrued, displayed per enrollment toggle, rules as above.
15. Official app name: Parlot (`APP_NAME = "Parlot"`). Visual identity, component library, breakpoints, and reader design as above.
16. Three developers share one approved dependency-linked ticket backlog per phase, without architectural tracks. Any confirmed developer may claim an eligible ticket through the authoritative Git-backed coordination ledger. Ticket-level path/resource reservations, contract-first agreement and delivery, separate build-plan approval, agent-created PRs, human non-author review and sequential merges, one coordinator-owned phase report/status, and human-controlled releases follow AGENTS.md. Platform and experience columns above describe scope, not ownership or blanket merge order. Automatic concurrent claiming remains disabled until the approved coordination tooling and private shared ledger are operational.
