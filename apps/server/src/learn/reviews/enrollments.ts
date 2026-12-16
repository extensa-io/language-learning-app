import type { FastifyPluginAsync } from "fastify";
import {
  enrollmentCreateSchema,
  enrollmentListResponseSchema,
  enrollmentSchema,
  enrollmentsPath,
  type Enrollment,
  type EnrollmentListResponse,
} from "@parlot/contracts";
import type { EnrollmentDocument } from "@parlot/db";
import { baselineRankForLevel, pathForLevel } from "@parlot/engine";
import { AppError, invalidRequestMessage } from "../../errors.ts";
import { sessionOf } from "../../me/session.ts";
import type { LearnServices } from "../routes.ts";

export const languageUnavailableMessage = "This language is not available.";
export const alreadyEnrolledMessage =
  "You are already enrolled in this language.";

const toEnrollment = (doc: EnrollmentDocument): Enrollment =>
  enrollmentSchema.parse({
    language: doc.language,
    level: doc.level,
    path: doc.path,
    placementCompletedAt: doc.placementCompletedAt?.toISOString() ?? null,
  });

/** `POST /api/enrollments` and `GET /api/enrollments` for the session user. */
export const enrollmentRoutes: FastifyPluginAsync<LearnServices> = async (
  app,
  { languages, enrollments },
) => {
  app.post(enrollmentsPath, async (request, reply): Promise<Enrollment> => {
    const body = enrollmentCreateSchema.safeParse(request.body);
    if (!body.success)
      throw new AppError("validation_error", invalidRequestMessage);
    const { user } = sessionOf(request);
    const language = await languages.findEnabled(body.data.language);
    if (language === null)
      throw new AppError("not_found", languageUnavailableMessage);
    const created = await enrollments.create(user._id, {
      language: language._id,
      level: body.data.level,
      path: pathForLevel(body.data.level),
      baselineRank: baselineRankForLevel(body.data.level),
    });
    if (!created.ok) throw new AppError("conflict", alreadyEnrolledMessage);
    return reply.status(201).send(toEnrollment(created.value));
  });

  app.get(enrollmentsPath, async (request): Promise<EnrollmentListResponse> => {
    const { user } = sessionOf(request);
    const list = await enrollments.list(user._id);
    return enrollmentListResponseSchema.parse({
      enrollments: list.map(toEnrollment),
    });
  });

  await Promise.resolve();
};
