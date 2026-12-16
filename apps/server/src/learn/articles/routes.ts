import type { FastifyPluginAsync } from "fastify";
import type { LearnServices } from "../routes.ts";

/**
 * Article, word and learner item routes. Registered inside the authenticated
 * `learn` plugin; routes under `/api/learn/:lang/` get `enrollmentOf(request)`.
 */
export const articleRoutes: FastifyPluginAsync<LearnServices> = async () => {
  await Promise.resolve();
};
