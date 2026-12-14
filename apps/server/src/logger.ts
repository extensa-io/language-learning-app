import type { FastifyServerOptions } from "fastify";
import type { LogLevel } from "./env.ts";

/** Field names whose values are never written to logs. */
export const redactedFields = [
  "authorization",
  "cookie",
  "password",
  "key",
  "token",
  "text",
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

export const loggerOptions = (
  level: LogLevel,
  destination?: LogDestination,
): NonNullable<FastifyServerOptions["logger"]> => ({
  level,
  redact: { paths: redactPaths, censor: redactedValue },
  serializers: { req: serializeRequest },
  ...(destination ? { stream: destination } : {}),
});
