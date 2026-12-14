import {
  apiErrorSchema,
  err,
  ok,
  type ErrorCode,
  type Result,
} from "@parlot/contracts";
import { z } from "zod";
import {
  currentSessionGeneration,
  notifyUnauthenticated,
} from "./unauthenticated";

/** Client-side failures that never come from the server; they stay out of the contracts. */
export const webErrorCodeSchema = z.enum(["invalid_response", "network_error"]);

export type WebErrorCode = z.infer<typeof webErrorCodeSchema>;

export type ApiClientErrorCode = ErrorCode | WebErrorCode;

export type ApiClientError = {
  readonly code: ApiClientErrorCode;
  /** Safe to show to the user. */
  readonly message: string;
  /** HTTP status when the server answered. */
  readonly status?: number;
};

export const DEFAULT_TIMEOUT_MS = 10_000;

const messages = {
  invalid_response: "The server sent a response the app could not read.",
  network_error: "Could not reach the server. Check your connection.",
  validation_error: "The request was not valid.",
} as const satisfies Partial<Record<ApiClientErrorCode, string>>;

/** Gateway statuses: a proxy answered, but the API behind it could not be reached. */
const unreachableStatuses = new Set([502, 503, 504]);
const validationStatuses = new Set([400, 422]);

type RequestOptions = {
  readonly method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly body?: unknown;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
  /** Set for calls where `unauthenticated` is an expected answer, such as login. */
  readonly ignoreUnauthenticated?: boolean;
};

/**
 * Pass as the schema when the endpoint answers with no body (204 or empty).
 * Without it, an empty success response is an invalid response.
 */
export const noContent = Symbol("noContent");

export function apiRequest(
  path: string,
  expect: typeof noContent,
  options?: RequestOptions,
): Promise<Result<undefined, ApiClientError>>;
export function apiRequest<T extends z.ZodType>(
  path: string,
  expect: T,
  options?: RequestOptions,
): Promise<Result<z.infer<T>, ApiClientError>>;
export async function apiRequest<T extends z.ZodType>(
  path: string,
  expect: T | typeof noContent,
  options: RequestOptions = {},
): Promise<Result<z.infer<T> | undefined, ApiClientError>> {
  const startedIn = currentSessionGeneration();
  const timeout = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  let response: Response;
  let text: string;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "include",
      headers,
      body: options.body === undefined ? null : JSON.stringify(options.body),
      signal,
    });
    text = await response.text();
  } catch {
    return failure("network_error");
  }

  if (!response.ok) {
    const failed = errorResult(response.status, text);
    if (
      !failed.ok &&
      failed.error.code === "unauthenticated" &&
      options.ignoreUnauthenticated !== true
    )
      notifyUnauthenticated(startedIn);
    return failed;
  }

  if (text.trim() === "") {
    return expect === noContent
      ? ok(undefined)
      : failure("invalid_response", response.status);
  }
  if (expect === noContent) return failure("invalid_response", response.status);

  const json = parseJson(text);
  if (!json.ok) return failure("invalid_response", response.status);
  const parsed = expect.safeParse(json.value);
  return parsed.success
    ? ok(parsed.data)
    : failure("invalid_response", response.status);
}

function errorResult(
  status: number,
  text: string,
): Result<never, ApiClientError> {
  const json = parseJson(text);
  const body = json.ok ? apiErrorSchema.safeParse(json.value) : undefined;
  if (body?.success) {
    // validation_error is only believable on a 400 or 422.
    if (
      body.data.code === "validation_error" &&
      !validationStatuses.has(status)
    )
      return failure("invalid_response", status);
    return err({ code: body.data.code, message: body.data.message, status });
  }
  if (validationStatuses.has(status))
    return failure("validation_error", status);
  if (unreachableStatuses.has(status)) return failure("network_error", status);
  return failure("invalid_response", status);
}

function failure(
  code: keyof typeof messages,
  status?: number,
): Result<never, ApiClientError> {
  return err(
    status === undefined
      ? { code, message: messages[code] }
      : { code, message: messages[code], status },
  );
}

/** Parse success is tracked separately so a schema accepting `undefined` never passes malformed JSON. */
function parseJson(
  text: string,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}
