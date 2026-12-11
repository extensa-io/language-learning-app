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

export const loggerOptions = (
  level: LogLevel,
  destination?: LogDestination,
): NonNullable<FastifyServerOptions["logger"]> => ({
  level,
  redact: { paths: redactPaths, censor: redactedValue },
  ...(destination ? { stream: destination } : {}),
});
