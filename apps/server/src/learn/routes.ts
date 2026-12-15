import type {
  FastifyPluginAsync,
  FastifyRequest,
  preHandlerAsyncHookHandler,
} from "fastify";
import type { Gateway } from "@parlot/ai";
import { languageParamsSchema } from "@parlot/contracts";
import type {
  ApiKeysRepository,
  ArticleAnalysesRepository,
  ArticlesRepository,
  EnrollmentDocument,
  EnrollmentsRepository,
  LanguageDocument,
  LanguagesRepository,
  LearnerItemsRepository,
  LexemesRepository,
  ReviewsRepository,
  UsersRepository,
} from "@parlot/db";
import { requireAuth } from "../auth/session.ts";
import { AppError } from "../errors.ts";
import type { LemmatizerClient } from "../lib/lemmatizer.ts";
import { sessionOf } from "../me/session.ts";
import { articleRoutes } from "./articles/routes.ts";
import type { GlossFiller } from "./glosses.ts";
import { languageRoutes } from "./languages.ts";
import { reviewRoutes } from "./reviews/routes.ts";

/** Everything the Phase 2 learn routes use. Repositories filter by the session user. */
export type LearnServices = {
  readonly users: UsersRepository;
  readonly apiKeys: ApiKeysRepository;
  readonly gateway: Gateway;
  readonly lemmatizer: LemmatizerClient;
  readonly glosses: GlossFiller;
  readonly languages: LanguagesRepository;
  readonly lexemes: LexemesRepository;
  readonly enrollments: EnrollmentsRepository;
  readonly learnerItems: LearnerItemsRepository;
  readonly reviews: ReviewsRepository;
  readonly articles: ArticlesRepository;
  readonly articleAnalyses: ArticleAnalysesRepository;
};

export type LearnRoutesOptions = LearnServices & {
  readonly sessionSecret: string;
};

/** The enrolled language of a `/api/learn/:lang/*` request. */
export type LearnContext = {
  readonly language: LanguageDocument;
  readonly enrollment: EnrollmentDocument;
};

declare module "fastify" {
  interface FastifyRequest {
    learn: LearnContext | null;
  }
}

/** Routes under this prefix require an enrollment in `:lang`. */
export const learnLanguagePrefix = "/api/learn/:lang/";

/** Same message for unknown, disabled and not-enrolled languages, so none is revealed. */
export const notEnrolledMessage = "You are not enrolled in this language.";

/**
 * Resolves `:lang` to an enabled language the session user is enrolled in. A
 * malformed code is a validation error; anything else unusable is `not_found`.
 */
export const requireEnrollment =
  (
    languages: LanguagesRepository,
    enrollments: EnrollmentsRepository,
  ): preHandlerAsyncHookHandler =>
  async (request) => {
    if (!request.routeOptions.url?.startsWith(learnLanguagePrefix)) return;
    const params = languageParamsSchema.safeParse(request.params);
    if (!params.success)
      throw new AppError(
        "validation_error",
        "Use a language code such as es-ES.",
      );
    const { user } = sessionOf(request);
    const language = await languages.findEnabled(params.data.lang);
    const enrollment =
      language === null ? null : await enrollments.find(user._id, language._id);
    if (language === null || enrollment === null)
      throw new AppError("not_found", notEnrolledMessage);
    request.learn = { language, enrollment };
  };

/** The enrollment resolved for this request; only valid on `/api/learn/:lang/*` routes. */
export const learnContextOf = (request: FastifyRequest): LearnContext => {
  if (request.learn === null)
    throw new AppError("not_found", notEnrolledMessage);
  return request.learn;
};

/**
 * The Phase 2 learning routes. Every route needs a session; routes under
 * `/api/learn/:lang/` also need an enrollment in that language. The `reviews` and
 * `articles` sub-plugins hold the area routes.
 */
export const learnRoutes: FastifyPluginAsync<LearnRoutesOptions> = async (
  app,
  options,
) => {
  const { sessionSecret, ...services } = options;
  app.decorateRequest("learn", null);
  app.addHook("preHandler", requireAuth(services.users, sessionSecret));
  app.addHook(
    "preHandler",
    requireEnrollment(services.languages, services.enrollments),
  );

  await app.register(languageRoutes, { languages: services.languages });
  await app.register(reviewRoutes, services);
  await app.register(articleRoutes, services);
};
