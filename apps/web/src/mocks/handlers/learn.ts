import {
  apiErrorSchema,
  enrollmentCreateSchema,
  enrollmentsPath,
  languageParamsSchema,
  languagesPath,
  progressRoute,
  reviewAnswerSchema,
  reviewQueueQuerySchema,
  reviewQueueRoute,
  reviewsRoute,
  type ApiError,
} from "@parlot/contracts";
import {
  apiErrorConflict,
  apiErrorNotEnrolled,
  apiErrorUnauthenticated,
  apiErrorValidation,
  languageList,
} from "@parlot/contracts/fixtures";
import { http, HttpResponse } from "msw";
import {
  answerMock,
  enrollMock,
  getMockQueue,
  isEnrolled,
  isMockLanguage,
  listMockEnrollments,
  progressMock,
} from "../learn-store";
import { getMockSession } from "../session-store";
import { failureFor } from "./failure";
import { readMockCondition } from "./mock-condition";

const notFound = apiErrorSchema.parse(apiErrorNotEnrolled);

const respond = (body: ApiError, status: number): Response =>
  HttpResponse.json(body, { status });

/**
 * Stateful mock of languages, enrollments, the review queue, review answers and
 * progress, held per mock user. `?mock=` conditions apply to every endpoint.
 * Starts with no enrollment; `?learn=enrolled` starts enrolled in Spanish.
 */
export const learnHandlers = [
  http.get(languagesPath, async ({ request }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    if (getMockSession() === null) return respond(apiErrorUnauthenticated, 401);
    return HttpResponse.json(languageList);
  }),
  http.get(enrollmentsPath, async ({ request }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return respond(apiErrorUnauthenticated, 401);
    return HttpResponse.json({ enrollments: listMockEnrollments(user) });
  }),
  http.post(enrollmentsPath, async ({ request }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return respond(apiErrorUnauthenticated, 401);
    const body = enrollmentCreateSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!body.success) return respond(apiErrorValidation, 400);
    if (!isMockLanguage(body.data.language)) return respond(notFound, 404);
    const created = enrollMock(user, body.data.language, body.data.level);
    return created === undefined
      ? respond(apiErrorConflict, 409)
      : HttpResponse.json(created, { status: 201 });
  }),
  http.get(reviewQueueRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return respond(apiErrorUnauthenticated, 401);
    const language = languageParamsSchema.safeParse(params);
    const query = reviewQueueQuerySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!language.success || !query.success)
      return respond(apiErrorValidation, 400);
    if (!isEnrolled(user, language.data.lang)) return respond(notFound, 404);
    return HttpResponse.json({ cards: getMockQueue(user, query.data.limit) });
  }),
  http.post(reviewsRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return respond(apiErrorUnauthenticated, 401);
    const language = languageParamsSchema.safeParse(params);
    const body = reviewAnswerSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!language.success || !body.success)
      return respond(apiErrorValidation, 400);
    if (!isEnrolled(user, language.data.lang)) return respond(notFound, 404);
    const result = answerMock(user, body.data, new Date());
    return result === undefined
      ? respond(notFound, 404)
      : HttpResponse.json(result);
  }),
  http.get(progressRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return respond(apiErrorUnauthenticated, 401);
    const language = languageParamsSchema.safeParse(params);
    if (!language.success) return respond(apiErrorValidation, 400);
    if (!isEnrolled(user, language.data.lang)) return respond(notFound, 404);
    return HttpResponse.json(progressMock(user, new Date()));
  }),
];
