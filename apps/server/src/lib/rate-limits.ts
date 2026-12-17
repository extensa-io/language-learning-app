import type { RateLimitOptions } from "@fastify/rate-limit";
import type { FastifyRequest } from "fastify";
import { AppError } from "../errors.ts";
import { sessionOf } from "../me/session.ts";

export const rateLimitedMessage =
  "Too many requests. Wait a minute and try again.";

/** Requests per user per minute on each route that calls a model. */
export const aiRequestsPerMinute = 30;
/** Articles a user may add per minute. */
export const ingestionRequestsPerMinute = 10;

export const rateLimitWindowMs = 60_000;

/** Counts by the verified session user, never by anything in the request. */
const sessionUserKey = (request: FastifyRequest): string =>
  sessionOf(request).user._id.toHexString();

/**
 * Per-user route limit. It runs as a route `preHandler`, after the plugin's
 * authentication (and enrollment) hooks, so unauthenticated requests are
 * rejected before they are counted. Each route keeps its own counter.
 */
const perUserLimit = (max: number): { rateLimit: RateLimitOptions } => ({
  rateLimit: {
    max,
    timeWindow: rateLimitWindowMs,
    hook: "preHandler",
    keyGenerator: sessionUserKey,
    errorResponseBuilder: () =>
      new AppError("rate_limited", rateLimitedMessage),
  },
});

/** Route config for model-backed routes. */
export const aiRateLimit = perUserLimit(aiRequestsPerMinute);
/** Route config for article ingestion. */
export const ingestionRateLimit = perUserLimit(ingestionRequestsPerMinute);
