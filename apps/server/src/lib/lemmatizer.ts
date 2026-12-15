import {
  err,
  lemmatizePath,
  lemmatizeRequestSchema,
  lemmatizeResponseSchema,
  ok,
  type LemmatizeResponse,
  type Result,
} from "@parlot/contracts";

export type LemmatizerFailureReason =
  "network" | "timeout" | "status" | "invalid_response";

/** Why the lemmatizer could not be used. Never carries the text or the token. */
export type LemmatizerError = {
  readonly code: "lemmatizer_unavailable";
  readonly reason: LemmatizerFailureReason;
  readonly status?: number;
};

export type LemmatizerClient = {
  readonly lemmatize: (
    language: string,
    text: string,
  ) => Promise<Result<LemmatizeResponse, LemmatizerError>>;
};

export type LemmatizerClientOptions = {
  /** Base URL of the lemmatizer, for example `http://localhost:8001`. */
  readonly url: string;
  readonly token: string;
  readonly timeoutMs?: number;
  readonly fetch?: typeof globalThis.fetch;
};

const failure = (
  reason: LemmatizerFailureReason,
  status?: number,
): Result<LemmatizeResponse, LemmatizerError> =>
  err({
    code: "lemmatizer_unavailable",
    reason,
    ...(status === undefined ? {} : { status }),
  });

/**
 * Client for the internal `POST /api/lemmatize` endpoint. Sends the shared bearer
 * token and accepts only responses that pass the contract schema.
 */
export const createLemmatizerClient = (
  options: LemmatizerClientOptions,
): LemmatizerClient => {
  const endpoint = new URL(lemmatizePath, options.url);
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 30_000;

  return {
    lemmatize: async (language, text) => {
      const body = lemmatizeRequestSchema.parse({ language, text });
      const signal = AbortSignal.timeout(timeoutMs);
      let response: Response;
      try {
        response = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            authorization: `Bearer ${options.token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
          signal,
        });
      } catch {
        return failure(signal.aborted ? "timeout" : "network");
      }
      if (response.status !== 200) {
        // Release the connection; an already-errored body must not escape.
        await response.body?.cancel().catch(() => undefined);
        return failure("status", response.status);
      }
      let json: unknown;
      try {
        json = await response.json();
      } catch {
        return failure(signal.aborted ? "timeout" : "invalid_response");
      }
      const parsed = lemmatizeResponseSchema.safeParse(json);
      return parsed.success ? ok(parsed.data) : failure("invalid_response");
    },
  };
};
