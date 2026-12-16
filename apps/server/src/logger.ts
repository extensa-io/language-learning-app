import {
  LogController,
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
} from "fastify";
import type { LogLevel } from "./env.ts";

/**
 * Field names whose values are never written to logs: credentials and secrets
 * from Phases 1 and 2 (passwords and their hashes, session cookies and tokens,
 * bring-your-own API keys, the encryption master key, AWS credentials, the
 * session secret, the lemmatizer token) and learner content (pasted text,
 * titles, answers and request bodies).
 */
export const redactedFields = [
  "authorization",
  "cookie",
  "password",
  "passwordHash",
  "key",
  "apiKey",
  "apiKeys",
  "token",
  "sessionSecret",
  "masterKey",
  "encryptionKey",
  "accessKeyId",
  "secretAccessKey",
  "lemmatizerToken",
  "text",
  "title",
  "answer",
  "body",
] as const;

/** Redaction paths: the fields at the top level, one level down, and in request headers. */
export const redactPaths = [
  ...redactedFields,
  ...redactedFields.map((field) => `*.${field}`),
  ...redactedFields.map((field) => `req.headers.${field}`),
];

export const redactedValue = "[Redacted]";

export type LogDestination = { write(message: string): void };

const stringField = (source: object, name: string): string | undefined => {
  const value: unknown = Reflect.get(source, name);
  return typeof value === "string" ? value : undefined;
};

/** Removes the query string, whose values may carry tokens or user content. */
export const pathOnly = (url: string): string => url.split("?", 1)[0] ?? "";

/**
 * Request log fields: method, path without query, host and client address. Headers
 * and query values are never included.
 */
export const serializeRequest = (
  request: unknown,
): { method?: string; url?: string; host?: string; remoteAddress?: string } => {
  if (typeof request !== "object" || request === null) return {};
  const method = stringField(request, "method");
  const url = stringField(request, "url");
  const host = stringField(request, "host");
  const remoteAddress = stringField(request, "ip");
  return {
    ...(method === undefined ? {} : { method }),
    ...(url === undefined ? {} : { url: pathOnly(url) }),
    ...(host === undefined ? {} : { host }),
    ...(remoteAddress === undefined ? {} : { remoteAddress }),
  };
};

/** The parts of a thrown value that are safe to log. */
export type SerializedError = {
  readonly type: string;
  readonly code?: string;
  readonly codeName?: string;
  /** `omittedMessage` for MongoDB server errors. */
  readonly message: string;
  /** Stack frames only, without the message line. */
  readonly stack: string;
};

export const omittedMessage = "[omitted]";

/**
 * MongoDB server errors whose messages quote stored values (a duplicate-key
 * error repeats the key, a validation error the document).
 */
const valueQuotingErrors: ReadonlySet<string> = new Set([
  "MongoServerError",
  "MongoBulkWriteError",
  "MongoWriteConcernError",
]);

/**
 * Logs a thrown value by type, code and stack frames. The message is dropped
 * for MongoDB server errors, which log their `code` and `codeName` instead;
 * other messages are written by code, not taken from stored data.
 */
export const serializeError = (error: unknown): SerializedError => {
  if (!(error instanceof Error))
    return { type: typeof error, message: omittedMessage, stack: "" };
  const code: unknown = Reflect.get(error, "code");
  const codeName: unknown = Reflect.get(error, "codeName");
  const frames = error.stack
    ?.split("\n")
    .filter((line) => line.trimStart().startsWith("at "))
    .join("\n");
  const quotesValues = valueQuotingErrors.has(error.name);
  return {
    type: error.name,
    ...(typeof code === "string" || typeof code === "number"
      ? { code: String(code) }
      : {}),
    ...(quotesValues && typeof codeName === "string" ? { codeName } : {}),
    message: quotesValues ? omittedMessage : error.message,
    stack: frames ?? "",
  };
};

/** The one log line written when a request completes. */
export type RequestLog = {
  readonly method: string;
  /** The matched route pattern, never the raw URL. */
  readonly route: string;
  readonly statusCode: number;
  readonly latencyMs: number;
  /** The session user, when the request had one. */
  readonly userId?: string;
};

/** The request-log fields for a completed request. */
export const requestLog = (
  request: FastifyRequest,
  reply: FastifyReply,
): RequestLog => {
  const userId = request.session?.user._id.toHexString();
  return {
    method: request.method,
    route: request.routeOptions.url ?? "(no route)",
    statusCode: reply.statusCode,
    latencyMs: Math.round(reply.elapsedTime),
    ...(userId === undefined ? {} : { userId }),
  };
};

/**
 * Writes one line per request when it completes (request id, method, route
 * pattern, status, latency and the session user) instead of Fastify's incoming
 * and completed lines, which carry the raw URL and the client address.
 */
export class RequestLogController extends LogController {
  override incomingRequest(): void {
    // Only the completion line is written.
  }

  override requestCompleted(
    error: Error | null | undefined,
    request: FastifyRequest,
    reply: FastifyReply,
  ): void {
    if (this.isLogDisabled(request)) return;
    const fields = requestLog(request, reply);
    if (error) reply.log.error({ ...fields, err: error }, "request errored");
    else reply.log.info(fields, "request completed");
  }
}

export const loggerOptions = (
  level: LogLevel,
  destination?: LogDestination,
): NonNullable<FastifyServerOptions["logger"]> => ({
  level,
  redact: { paths: redactPaths, censor: redactedValue },
  serializers: { req: serializeRequest, err: serializeError },
  ...(destination ? { stream: destination } : {}),
});
