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
