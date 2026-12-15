import type { FastifyPluginAsync } from "fastify";
import type { LearnServices } from "../routes.ts";

/**
 * Enrollments, reviews and progress routes. Registered inside the authenticated
 * `learn` plugin; routes under `/api/learn/:lang/` get `enrollmentOf(request)`.
 */
export const reviewRoutes: FastifyPluginAsync<LearnServices> = async () => {
  await Promise.resolve();
};
