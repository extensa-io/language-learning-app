# @parlot/contracts

Zod schemas shared by the API server and the web client. Types are derived with
`z.infer`; fixtures in `src/fixtures/` are validated against these schemas and are
reusable as MSW handler payloads.

Behavior below was agreed with the API consumer before the schemas were written.
Changes require a separate reviewed contract amendment.

Exports: `@parlot/contracts` (schemas, types, `ok`/`err`, `resultSchema`, route paths)
and `@parlot/contracts/fixtures` (valid and intentionally invalid payloads).

## Result and errors

```ts
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
```

API error responses use one body shape:

```json
{ "code": "not_found", "message": "Article not found." }
```

`message` is always user-safe. Internal causes are logged (redacted) and never
serialized.

| `code`             | HTTP status |
| ------------------ | ----------- |
| `validation_error` | 400         |
| `unauthenticated`  | 401         |
| `budget_exceeded`  | 402         |
| `forbidden`        | 403         |
| `needs_api_key`    | 403         |
| `not_found`        | 404         |
| `conflict`         | 409         |
| `rate_limited`     | 429         |
| `provider_error`   | 502         |
| `internal_error`   | 500         |

`internal_error` covers unexpected failures and always carries the fixed message
`"Something went wrong."` (`internalErrorMessage`). The mapping is exported as
`errorHttpStatus`.

The client maps transport failures (network error, non-JSON body, body failing its
schema) to `validation_error` locally; these never come from the server.

## `GET /api/health`

- Auth: none. Exposes no configuration, connection strings or error details.
- Headers: `Cache-Control: no-store`.
- Behavior: pings the database with a 1 second timeout.
- `200` in both cases below; the API process answering is what `status: "ok"` means.

```json
{ "status": "ok", "version": "9e5064f", "db": "ok" }
```

```json
{ "status": "ok", "version": "9e5064f", "db": "down" }
```

- `version`: short Git commit SHA of the deployment when available, otherwise the
  server package version. Non-empty string.
- Retry/idempotency: safe GET, no side effects. Pagination, ordering and timestamps
  do not apply.
- Client states: loading, ok (`db: "ok"`), database down (`db: "down"`), unreachable
  (no response or non-2xx), invalid response (body fails the schema).

## `GET /api/lemmatize/health` (internal)

- Auth: `Authorization: Bearer <LEMMATIZER_TOKEN>`, compared in constant time.
- `200` with the token:

```json
{ "status": "ok" }
```

- `401` when the header is missing, malformed or the token is wrong, with
  `WWW-Authenticate: Bearer`. The body is not part of the contract and TypeScript
  callers do not parse it.
- Retry/idempotency: safe GET, no side effects.

## Phase 1: accounts, admin, API keys and AI access

### Conventions for every Phase 1 route

- **Session.** A signed token in the httpOnly, `Secure`, `SameSite=Lax` cookie
  `parlot_session` (`sessionCookieName`), valid for 7 days. It carries the user id,
  role and token version. The role always comes from the server, never from the
  request.
- **Authenticated routes** (everything except login and logout) return
  `401 unauthenticated` when the cookie is missing, invalid or expired, when the user
  is disabled, or when the token version no longer matches the stored one (role
  change or disable). Logout never requires a valid session, so a stale or expired
  cookie can always be cleared.
- **Origin check.** Every non-GET request whose `Origin` header is not `APP_ORIGIN`
  returns `403 forbidden` before any other processing.
- **Validation.** A body or path parameter failing its schema returns
  `400 validation_error`. Request schemas strip unknown fields, so extra fields
  such as `role` in `PATCH /api/me` are ignored, never applied.
- **Ownership.** `/api/me/*` routes act only on the session user. No route takes a
  user id from the request to reach user-owned data.
- **Admin routes** (`/api/admin/*`) return `403 forbidden` to learners on every
  request and expose account metadata only: never passwords, keys, articles,
  answers, exercises or review history.
- **Timestamps** are UTC ISO 8601 strings. IDs are 24-character lowercase hex
  strings.
- **Errors** use the `ApiError` body and status table above.

### `POST /api/auth/login`

- Auth: none. Origin check applies.
- Body: `LoginRequest` `{ email, password }`. The email is trimmed and lowercased.
- `200` `MeResponse` and sets the session cookie.
- `401 unauthenticated`: unknown email, wrong password or disabled account. All
  three return the same message, so the response never reveals whether an account
  exists.
- `429 rate_limited`: the sixth attempt within one minute for the same email and
  IP, whether or not the earlier attempts succeeded.
- `400 validation_error`.
- Retry: safe to retry after `429` once the minute passes. Logging in again issues
  a new cookie; earlier cookies stay valid until they expire or the token version
  changes.

### `POST /api/auth/logout`

- Auth: session optional; logging out without a valid session still succeeds.
  Origin check applies.
- Body: none.
- `204` with no body; clears the session cookie.
- Idempotent.

### `GET /api/me`

- Auth: session.
- `200` `MeResponse` `{ user: SessionUser, ai: { source } }`. `ai.source` is
  `byok` when the user has at least one stored key, otherwise `shared` when the
  admin enabled the shared key for them, otherwise `none`.
- `401 unauthenticated`.

### `PATCH /api/me`

- Auth: session. Origin check applies.
- Body: `MeUpdate` `{ displayName }`, trimmed, 1 to 80 characters.
- `200` `MeResponse` with the updated user.
- `400 validation_error`, `401 unauthenticated`, `403 forbidden` (Origin).
- Idempotent: sending the same name twice returns the same result.

### `GET /api/admin/users`

- Auth: session with role `admin`.
- `200` `UserListResponse` `{ users: UserSummary[] }`, sorted by email ascending.
  No pagination at this scale.
- `401 unauthenticated`, `403 forbidden` (learner).

### `POST /api/admin/users`

- Auth: session with role `admin`. Origin check applies.
- Body: `UserCreate` `{ email, displayName, role, password }`. Password is 12 to 256
  characters. The user is created `active` with `sharedKeyEnabled: false`.
- `201` `UserSummary`.
- `409 conflict`: a user with this email already exists (compared after
  lowercasing).
- `400 validation_error`, `401 unauthenticated`, `403 forbidden`.
- Not idempotent: retrying a successful create returns `409`.

### `PATCH /api/admin/users/:id`

- Auth: session with role `admin`. Origin check applies.
- Params: `UserIdParams` `{ id }`.
- Body: `UserUpdate` with at least one of `status`, `role`, `sharedKeyEnabled`.
- `200` `UserSummary` with the updated values.
- A change of `status` or `role` increments the user's token version, which signs
  them out of every session immediately. Changing `sharedKeyEnabled` alone does not.
- `403 forbidden`: an admin tries to disable themselves or change their own role,
  or the caller is not an admin.
- `404 not_found`: no user with this id.
- `400 validation_error`, `401 unauthenticated`.
- Idempotent: repeating an update returns the same summary. Repeating an update
  that sets `status` or `role` to its current value does not increment the token
  version.

### `GET /api/me/api-keys`

- Auth: session.
- `200` `ApiKeyListResponse` `{ keys: ApiKeySummary[] }`, at most one per provider,
  sorted by provider. Each entry has only the provider, the last four characters
  and `createdAt`; the full key is never returned.
- `401 unauthenticated`.

### `PUT /api/me/api-keys/:provider`

- Auth: session. Origin check applies.
- Params: `ApiKeyParams` `{ provider: "openai" | "anthropic" }`.
- Body: `ApiKeyPut` `{ key }`, trimmed, 20 to 512 characters, no spaces.
- Stores the key encrypted, replacing any existing key for that provider.
- `200` `ApiKeySummary` for the stored key. `createdAt` is the time of this store.
- `400 validation_error` (body or unknown provider), `401 unauthenticated`,
  `403 forbidden` (Origin).
- Idempotent per provider: the last stored key wins. The key is not checked
  against the provider here; use `POST /api/me/ai/test`.

### `DELETE /api/me/api-keys/:provider`

- Auth: session. Origin check applies.
- Params: `ApiKeyParams`.
- `204` with no body, whether or not a key was stored for that provider.
- `400 validation_error` (unknown provider), `401 unauthenticated`,
  `403 forbidden` (Origin).
- Idempotent.

### `POST /api/me/ai/test`

- Auth: session. Origin check applies.
- Body: none.
- Runs one short test request through the model gateway using the same key
  resolution as every AI feature: the user's own key (OpenAI, then Anthropic), else
  the shared Bedrock key when the admin enabled it for them.
- `200` `AiTestResult` `{ ok: true, source, provider, model, latencyMs }`. `source`
  `byok` pairs with `openai` or `anthropic`; `shared` pairs with `bedrock`.
  `latencyMs` is a non-negative integer.
- `403 needs_api_key`: no own key and the shared key is not enabled. No provider is
  called.
- `502 provider_error`: the provider rejected the key, failed, timed out or
  returned output that failed validation. The message never includes provider
  error details or the key.
- `401 unauthenticated`, `403 forbidden` (Origin).
- Retry: safe to retry; it changes no stored data.

### Phase 1 fixtures

`@parlot/contracts/fixtures` exports, all validated against their schemas in
`fixtures.test.ts`:

- Users: `adminUser`; `learnerA` (shared key enabled); `learnerB` (brings an OpenAI
  key); `learnerDisabled`; `userList`.
- Me: `meAdmin` (`none`), `meLearnerShared` (`shared`), `meLearnerByok` (`byok`).
- Keys: `apiKeyOpenAi`, `apiKeyListLearnerB`, `apiKeyListEmpty`.
- AI test: `aiTestByok`, `aiTestShared`.
- Errors: `apiErrorNeedsApiKey`, `apiErrorProviderError`, `apiErrorUnauthenticated`,
  `apiErrorRateLimited`, `apiErrorForbidden`, `apiErrorConflict`,
  `apiErrorValidation`.
- Invalid payloads: `userSummaryInvalidRole`, `meResponseInvalidAiSource`,
  `apiKeySummaryInvalidLast4`, `aiTestInvalidSourceProvider`.

## Phase 2: enrollment, reviews, progress, articles and words

Hackathon cut: Spanish (`es-ES`) only, flashcard reviews only, pasted text only.
Placement, Today, gamification, links, feeds, similar articles and exercises are not
part of this contract.

### Conventions for every Phase 2 route

- All Phase 1 conventions apply: session cookie, `401 unauthenticated`, the Origin
  check on non-GET requests (`403 forbidden`), `400 validation_error` for any body,
  query or path parameter that fails its schema (unknown fields are stripped),
  UTC ISO 8601 timestamps, 24-character hex ids and the `ApiError` body. No new
  error codes are added.
- **Language.** `:lang` is a language code such as `es-ES` (`languageCodeSchema`).
  A malformed code is `400 validation_error`. A well-formed code that is unknown,
  disabled, or one the learner is not enrolled in is `404 not_found` on every
  `/api/learn/:lang/*` route, with the same status and the message in
  `apiErrorNotEnrolled`, so the response never reveals which it was.
- **Ownership.** Every `/api/learn/*` and `/api/enrollments` route acts only on the
  session user. The user id never comes from the request. An id that belongs to
  another user, or to another language, is `404 not_found`, indistinguishable from
  an id that does not exist.
- **Part of speech** is a spaCy universal tag (`posSchema`), including `SPACE`.
- **Scheduling** is computed only by the server's FSRS engine. No request field and
  no model output sets a due date.
- **Gloss** is always `string | null`. `null` means no English gloss could be
  generated (no API key, provider failure or invalid output); the feature keeps
  working and clients show an unavailable note. A missing gloss is never an error
  status.

### `GET /api/languages`

- Auth: session.
- `200` `LanguageListResponse` `{ languages: LanguageSummary[] }`: enabled languages
  only, sorted by `name`.
- `401 unauthenticated`.

### `POST /api/enrollments`

- Auth: session. Origin check applies.
- Body: `EnrollmentCreate` `{ language, level }`; `level` is `A1`, `A2`, `B1`, `B2`
  or `C1`, the level the learner chooses to start at. `path`, `placementCompletedAt`
  and any other field in the body are ignored.
- `201` `Enrollment` `{ language, level, path, placementCompletedAt }`. The server
  derives `path` (`beginner` or `reader`) from the level, and
  `placementCompletedAt` is `null`.
- `400 validation_error` (malformed body), `404 not_found` (language unknown or not
  enabled), `409 conflict` (already enrolled in this language; the existing
  enrollment is unchanged), `401 unauthenticated`, `403 forbidden` (Origin).
- Not idempotent: a retry after a lost `201` returns `409`; clients then call
  `GET /api/enrollments`.

### `GET /api/enrollments`

- Auth: session.
- `200` `EnrollmentListResponse` `{ enrollments: Enrollment[] }`: the session user's
  enrollments, sorted by `language`. Empty for a new account.
- `401 unauthenticated`.

### `GET /api/learn/:lang/reviews/queue`

- Auth: session. Params: `LanguageParams`. Query: `ReviewQueueQuery` `{ limit }`,
  integer 1 to 50, default 20.
- `200` `ReviewQueue` `{ cards: ReviewCard[] }`, at most `limit` cards, in this
  order: due items by due time ascending (ties by item id), then new lexemes by
  frequency rank ascending, up to the remaining daily new-word limit for the
  current UTC day. Empty when nothing is due or available.
- A due card has an `itemId` and `isNew: false`; a new card has `itemId: null` and
  `isNew: true` (enforced by the schema). `gloss` is `string | null`.
- `400 validation_error` (limit or `:lang`), `401 unauthenticated`,
  `404 not_found` (not enrolled).
- Safe to retry. Reading the queue does not create items; they are created by the
  first answer.

### `POST /api/learn/:lang/reviews`

- Auth: session. Origin check applies. Params: `LanguageParams`.
- Body: `ReviewAnswer` `{ itemId | lexemeId, rating, latencyMs }`: exactly one of
  `itemId` (an existing card) or `lexemeId` (a new card), `rating` one of `again`,
  `hard`, `good`, `easy`, `latencyMs` an integer from 0 to 3,600,000.
- Applies the rating with the FSRS engine, stores the updated item and writes one
  review event. A `lexemeId` with no item yet creates the item first; if an item
  already exists for it, the rating applies to that item.
- `200` `ReviewResult` `{ itemId, due }`: the item id (new or existing) and its next
  due time.
- `400 validation_error` (including both or neither id), `401 unauthenticated`,
  `403 forbidden` (Origin), `404 not_found` (not enrolled, unknown `lexemeId`, or an
  item id that is not the user's in this language).
- Not idempotent: each answer is one review event. Clients do not retry
  automatically after a timeout; they refetch the queue.

### `GET /api/learn/:lang/progress`

- Auth: session. Params: `LanguageParams`.
- `200` `ProgressSummary`: `counts { learning, known }` of the learner's items;
  `dueToday` (items due by the end of the current UTC day); `estimatedKnownWords`
  (known items plus words below the enrollment baseline); `reviewsLast7Days`,
  exactly seven `{ day, count }` entries, oldest first, ending with today's UTC
  day, zero for days without reviews.
- `401 unauthenticated`, `404 not_found` (not enrolled).
- New enrollments return zero counts and seven zero days (`progressSummaryEmpty`).

### `POST /api/learn/:lang/articles`

- Auth: session. Origin check applies. Params: `LanguageParams`.
- Body: `ArticleCreate`, a discriminated union on `kind`. Only
  `{ kind: "text", title?, text }` exists; `text` is 200 to 50,000 characters after
  trimming and `title` is 1 to 200 characters. `kind: "link"` is rejected with
  `400` until a later contract adds it.
- Analyzes the text, stores the article for the session user and returns its list
  entry. Identical text (after normalization) pasted again by the same user returns
  the existing article.
- `201` `ArticleListItem` for a new article; `200` `ArticleListItem` for an
  existing one. `source` is `text`. A missing title is derived by the server from
  the first words of the text.
- `400 validation_error` (too short, too long, unknown kind, bad title),
  `401 unauthenticated`, `403 forbidden` (Origin), `404 not_found` (not enrolled),
  `502 provider_error` (the analysis service is unavailable or returned invalid
  output; nothing is stored, message in `apiErrorAnalysisUnavailable`).
- Safe to retry: a duplicate returns `200` with the same article.

### `GET /api/learn/:lang/articles`

- Auth: session. Params: `LanguageParams`. Query: `ArticleListQuery`
  `{ sort: "recent" }` (the default and only value; `recommended` is deferred and
  fails validation).
- `200` `ArticleListResponse` `{ articles: ArticleListItem[] }`: the session user's
  articles in this language, newest `createdAt` first (ties by id descending), at
  most 100, no pagination in this cut. `knownRatio` is known tokens over
  non-ignored tokens, `newLemmaCount` the distinct unknown lemmas, `wordCount` the
  alphabetic tokens; all are computed per request from the learner's current items.
- `400 validation_error`, `401 unauthenticated`, `404 not_found` (not enrolled).

### `GET /api/learn/:lang/articles/:id`

- Auth: session. Params: `ArticleParams` `{ lang, id }`.
- `200` `ArticleDetail` `{ id, title, text, tokens, knownRatio }`. `tokens` are the
  alphabetic word tokens in text order, non-overlapping, with `start` and `end`
  offsets into `text` (UTF-16 code units, end exclusive). Each token has its
  `lemma`, `pos`, `lexemeId` and `status` (`known`, `learning`, `unknown`,
  `ignored`). `lexemeId` is `null` for a lemma missing from the lexicon, which is
  always `unknown`. Proper nouns and numbers are `ignored`. Status reflects the
  learner's items at request time.
- `400 validation_error`, `401 unauthenticated`,
  `404 not_found` (no such article for this user, language or id).

### `DELETE /api/learn/:lang/articles/:id`

- Auth: session. Origin check applies. Params: `ArticleParams`.
- `204` with no body. Deletes only the user's own article; learner items created
  from its words stay.
- `400 validation_error`, `401 unauthenticated`, `403 forbidden` (Origin),
  `404 not_found` (no such article for this user).
- Not idempotent: a retry after a lost `204` returns `404`, which clients treat as
  already deleted.

### `GET /api/learn/:lang/words/:lexemeId`

- Auth: session. Params: `WordParams` `{ lang, lexemeId }`.
- `200` `WordLookup` `{ lexemeId, lemma, pos, gloss, status }`. `status` is the
  learner's current status for the lexeme. `gloss` is `null` when unavailable.
- `400 validation_error`, `401 unauthenticated`,
  `404 not_found` (not enrolled, or the lexeme is not in this language).
- Safe to retry.

### `POST /api/learn/:lang/items`

- Auth: session. Origin check applies. Params: `LanguageParams`.
- Body: `LearnItemCreate` `{ lexemeId }`.
- Adds the word to the learner's reviews with source `article`, scheduled by the
  engine.
- `201` `LearnItem` `{ itemId, lexemeId, status }` for a new item (`status`
  `learning`); `200` with the existing item when the word was already added.
- `400 validation_error`, `401 unauthenticated`, `403 forbidden` (Origin),
  `404 not_found` (not enrolled or unknown lexeme).
- Idempotent per lexeme.

### `POST /api/lemmatize` (internal)

Called only by the API server, never by the browser, and not part of the public
`ApiError` surface.

- Auth: `Authorization: Bearer <LEMMATIZER_TOKEN>`.
- Body: `LemmatizeRequest` `{ language, text }`, `text` 1 to 50,000 characters,
  used byte-for-byte (not trimmed).
- `200` `LemmatizeResponse`: `tokens[] { text, lemma, pos, start, end, isAlpha,
isPunct }` in text order, and `sentences[] { start, end }`. Every offset is a
  UTF-16 code unit index into the request `text`, end exclusive, so
  `text.slice(start, end)` in JavaScript returns the token. A producer that counts
  code points (such as Python strings) converts before responding. Whitespace
  tokens may be returned with `pos: "SPACE"`; the server ignores them when
  building an article.
- `401` missing or wrong token, `413` text over 50,000 characters, `422` unknown or
  unsupported language or invalid body. These bodies come from the lemmatizer and
  are not `ApiError`; the server client validates every response with
  `LemmatizeResponse` and maps any failure to `502 provider_error`.
- Safe to retry.

### Phase 2 fixtures

`@parlot/contracts/fixtures` also exports, all validated in `fixtures.test.ts`:

- Languages and enrollment: `languageList`, `enrollmentCreateSpanishB1`,
  `enrollmentListSpanishB1`, `enrollmentListEmpty`.
- Reviews: `reviewQueue` (a due card, a new card and a null-gloss card),
  `reviewQueueEmpty`, `reviewAnswerExisting`, `reviewAnswerNew`, `reviewResult`.
- Progress: `progressSummary`, `progressSummaryEmpty`.
- Articles: `articleCreateText`, `articleDetail` (every token status, with and
  without a lexeme id), `articleList`, `articleListEmpty`.
- Words: `wordLookupTener`, `wordLookupNoGloss`, `learnItemTener`.
- Lemmatizer: `lemmatizeRequestSpanish`, `lemmatizeResponseSpanish`.
- Errors: `apiErrorNotEnrolled`, `apiErrorArticleTooShort`,
  `apiErrorAnalysisUnavailable`.
- Invalid payloads: `reviewCardInvalidNewWithItem`, `reviewAnswerInvalidBothIds`,
  `articleTokenInvalidStatus`, `progressInvalidSixDays`, `enrollmentInvalidLevel`.
- Ids: `lexemeIdTener`, `lexemeIdCasa`, `lexemeIdCorrer`, `itemIdCasa`, `itemIdCorrer`, `articleIdParque`.

### Open questions for the consumer review

- `ProgressSummary.counts` has `learning` and `known` only; `unknown` is unbounded
  and not counted. Say if the progress page needs another bucket.
- `ArticleDetail` omits `source`, `createdAt` and `wordCount`; add them in this
  review if the reader header needs them.
