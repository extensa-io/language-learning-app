import {
  apiErrorSchema,
  articleCreateSchema,
  articleListQuerySchema,
  articleParamsSchema,
  articleRoute,
  articlesRoute,
  articleTextMaxLength,
  itemsRoute,
  languageParamsSchema,
  learnItemCreateSchema,
  wordParamsSchema,
  wordRoute,
  type ApiError,
} from "@parlot/contracts";
import {
  apiErrorAnalysisUnavailable,
  apiErrorArticleTooShort,
  apiErrorNotEnrolled,
  apiErrorUnauthenticated,
  apiErrorValidation,
} from "@parlot/contracts/fixtures";
import { http, HttpResponse } from "msw";
import { isEnrolled } from "../learn-store";
import {
  addMockItem,
  createMockArticle,
  deleteMockArticle,
  getMockArticle,
  getMockWord,
  listMockArticles,
} from "../library-store";
import { getMockSession } from "../session-store";
import { failureFor } from "./failure";
import { readMockCondition } from "./mock-condition";

/** Pasted text containing this marker makes the analysis fail, so the error path can be tried. */
export const analysisUnavailableMarker = "[mock:analysis-unavailable]";

const notFound: ApiError = apiErrorNotEnrolled;
const articleNotFound = apiErrorSchema.parse({
  code: "not_found",
  message: "Article not found.",
});
const tooLong = apiErrorSchema.parse({
  code: "validation_error",
  message: `Paste at most ${articleTextMaxLength.toLocaleString("en-US")} characters of text.`,
});

const respond = (body: ApiError, status: number): Response =>
  HttpResponse.json(body, { status });

/** Why the pasted text was refused, as the real endpoint words it. */
function createFailure(body: unknown): ApiError {
  const text =
    typeof body === "object" && body !== null && "text" in body
      ? body.text
      : undefined;
  if (typeof text === "string" && text.trim().length > articleTextMaxLength)
    return tooLong;
  if (typeof text === "string" && text.trim().length > 0)
    return apiErrorArticleTooShort;
  return apiErrorValidation;
}

/**
 * Stateful mock of the library, the reader's article and word lookups, and adding a
 * word to the learner's reviews, held per mock user. `?mock=` conditions apply to
 * every endpoint. Words are found by lexeme id; a token with no lexeme id has none.
 */
export const libraryHandlers = [
  http.get(articlesRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return respond(apiErrorUnauthenticated, 401);
    const language = languageParamsSchema.safeParse(params);
    const query = articleListQuerySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!language.success || !query.success)
      return respond(apiErrorValidation, 400);
    if (!isEnrolled(user, language.data.lang)) return respond(notFound, 404);
    return HttpResponse.json({ articles: listMockArticles(user) });
  }),
  http.post(articlesRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return respond(apiErrorUnauthenticated, 401);
    const language = languageParamsSchema.safeParse(params);
    if (!language.success) return respond(apiErrorValidation, 400);
    if (!isEnrolled(user, language.data.lang)) return respond(notFound, 404);
    const raw: unknown = await request.json().catch(() => null);
    const body = articleCreateSchema.safeParse(raw);
    if (!body.success) return respond(createFailure(raw), 400);
    if (body.data.text.includes(analysisUnavailableMarker))
      return respond(apiErrorAnalysisUnavailable, 502);
    const { item, created } = createMockArticle(user, body.data, new Date());
    return HttpResponse.json(item, { status: created ? 201 : 200 });
  }),
  http.get(articleRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return respond(apiErrorUnauthenticated, 401);
    const parsed = articleParamsSchema.safeParse(params);
    if (!parsed.success) return respond(apiErrorValidation, 400);
    if (!isEnrolled(user, parsed.data.lang)) return respond(notFound, 404);
    const article = getMockArticle(user, parsed.data.id);
    return article === undefined
      ? respond(articleNotFound, 404)
      : HttpResponse.json(article);
  }),
  http.delete(articleRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return respond(apiErrorUnauthenticated, 401);
    const parsed = articleParamsSchema.safeParse(params);
    if (!parsed.success) return respond(apiErrorValidation, 400);
    if (!isEnrolled(user, parsed.data.lang)) return respond(notFound, 404);
    return deleteMockArticle(user, parsed.data.id)
      ? new HttpResponse(null, { status: 204 })
      : respond(articleNotFound, 404);
  }),
  http.get(wordRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return respond(apiErrorUnauthenticated, 401);
    const parsed = wordParamsSchema.safeParse(params);
    if (!parsed.success) return respond(apiErrorValidation, 400);
    if (!isEnrolled(user, parsed.data.lang)) return respond(notFound, 404);
    const word = getMockWord(user, parsed.data.lexemeId);
    return word === undefined
      ? respond(notFound, 404)
      : HttpResponse.json(word);
  }),
  http.post(itemsRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return respond(apiErrorUnauthenticated, 401);
    const language = languageParamsSchema.safeParse(params);
    const body = learnItemCreateSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!language.success || !body.success)
      return respond(apiErrorValidation, 400);
    if (!isEnrolled(user, language.data.lang)) return respond(notFound, 404);
    const added = addMockItem(user, body.data.lexemeId);
    return added === undefined
      ? respond(notFound, 404)
      : HttpResponse.json(added.item, { status: added.created ? 201 : 200 });
  }),
];
