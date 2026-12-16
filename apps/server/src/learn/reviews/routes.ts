import type { FastifyPluginAsync } from "fastify";
import type { LearnServices } from "../routes.ts";
import { answerRoutes } from "./answers.ts";
import { enrollmentRoutes } from "./enrollments.ts";
import { progressRoutes } from "./progress.ts";
import { queueRoutes } from "./queue.ts";

/**
 * Enrollments, reviews and progress routes. Registered inside the authenticated
 * `learn` plugin; routes under `/api/learn/:lang/` get `learnContextOf(request)`.
 */
export const reviewRoutes: FastifyPluginAsync<LearnServices> = async (
  app,
  services,
) => {
  await app.register(enrollmentRoutes, services);
  await app.register(queueRoutes, services);
  await app.register(answerRoutes, services);
  await app.register(progressRoutes, services);
};
