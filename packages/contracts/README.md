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
