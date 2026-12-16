import type { FastifyPluginAsync } from "fastify";
import { ObjectId } from "mongodb";
import {
  articleCreateSchema,
  articleDetailSchema,
  articleListItemSchema,
  articleListQuerySchema,
  articleListResponseSchema,
  articleParamsSchema,
  articleRoute,
  articlesRoute,
  itemsRoute,
  learnItemCreateSchema,
  learnItemSchema,
  wordLookupSchema,
  wordParamsSchema,
  wordRoute,
  type ArticleDetail,
  type ArticleListItem,
  type ArticleListResponse,
  type LearnItem,
  type WordLookup,
} from "@parlot/contracts";
import { newCard } from "@parlot/engine";
import type { ArticleDocument } from "@parlot/db";
import { AppError, invalidRequestMessage } from "../../errors.ts";
import { aiRateLimit, ingestionRateLimit } from "../../lib/rate-limits.ts";
import { sessionOf } from "../../me/session.ts";
import { learnContextOf, type LearnServices } from "../routes.ts";
import { ingestText } from "./ingest.ts";
import { scoreAnalyses, statusOf, type ScoredArticle } from "./status.ts";

export const analysisUnavailableMessage =
  "The article could not be analyzed right now. Try again.";
export const articleNotFoundMessage = "Article not found.";
export const wordNotFoundMessage = "Word not found.";
export const textTooLongMessage = "Paste at most 50,000 characters.";

/** Most articles returned by the list. */
export const articleListLimit = 100;

const parse = <T>(
  schema: {
    safeParse: (
      value: unknown,
    ) => { success: true; data: T } | { success: false };
  },
  value: unknown,
): T => {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new AppError("validation_error", invalidRequestMessage);
  return result.data;
};

const toListItem = (
  article: ArticleDocument,
  scored: ScoredArticle | undefined,
): ArticleListItem =>
  articleListItemSchema.parse({
    id: article._id.toHexString(),
    title: article.title,
    source: article.source,
    knownRatio: scored?.knownRatio ?? 0,
    newLemmaCount: scored?.newLemmaCount ?? 0,
    wordCount: scored?.wordCount ?? 0,
    createdAt: article.createdAt.toISOString(),
  });

/**
 * Article, word and learner item routes inside the authenticated `learn` plugin.
 * Every route is under `/api/learn/:lang/`, so the enrollment is resolved first.
 */
export const articleRoutes: FastifyPluginAsync<LearnServices> = async (
  app,
  services,
) => {
  const score = (
    userId: ObjectId,
    enrollment: Parameters<typeof scoreAnalyses>[2],
    analyses: Parameters<typeof scoreAnalyses>[3],
  ) => scoreAnalyses(services, userId, enrollment, analyses, new Date());

  app.post(
    articlesRoute,
    { config: ingestionRateLimit },
    async (request, reply): Promise<ArticleListItem> => {
      const { user } = sessionOf(request);
      const { enrollment } = learnContextOf(request);
      const body = parse(articleCreateSchema, request.body);
      const result = await ingestText(services, user._id, {
        language: enrollment.language,
        ...(body.title === undefined ? {} : { title: body.title }),
        text: body.text,
      });
      if (!result.ok) {
        const { error } = result;
        if (error.code === "text_too_long")
          throw new AppError("validation_error", textTooLongMessage);
        request.log.warn(
          { reason: error.reason, status: error.status },
          "articles: lemmatizer unavailable",
        );
        throw new AppError("provider_error", analysisUnavailableMessage);
      }
      const { created, article, analysis } = result.value;
      const scored = await score(user._id, enrollment, [analysis]);
      void reply.code(created ? 201 : 200);
      return toListItem(article, scored.get(analysis._id));
    },
  );

  app.get(articlesRoute, async (request): Promise<ArticleListResponse> => {
    const { user } = sessionOf(request);
    const { enrollment } = learnContextOf(request);
    parse(articleListQuerySchema, request.query);
    const articles = await services.articles.listRecent(
      user._id,
      enrollment.language,
      articleListLimit,
    );
    const analyses = await services.articleAnalyses.findByIds([
      ...new Set(articles.map((article) => article.analysisId)),
    ]);
    const scored = await score(user._id, enrollment, analyses);
    return articleListResponseSchema.parse({
      articles: articles.map((article) =>
        toListItem(article, scored.get(article.analysisId)),
      ),
    });
  });

  app.get(articleRoute, async (request): Promise<ArticleDetail> => {
    const { user } = sessionOf(request);
    const { enrollment } = learnContextOf(request);
    const params = parse(articleParamsSchema, request.params);
    const article = await services.articles.findById(
      user._id,
      enrollment.language,
      ObjectId.createFromHexString(params.id),
    );
    if (article === null)
      throw new AppError("not_found", articleNotFoundMessage);
    const analysis = await services.articleAnalyses.findById(
      article.analysisId,
    );
    if (analysis === null) throw new Error("article analysis is missing");
    const scored = (await score(user._id, enrollment, [analysis])).get(
      analysis._id,
    );
    return articleDetailSchema.parse({
      id: article._id.toHexString(),
      title: article.title,
      text: article.text,
      tokens: scored?.tokens ?? [],
      knownRatio: scored?.knownRatio ?? 0,
    });
  });

  app.delete(articleRoute, async (request, reply) => {
    const { user } = sessionOf(request);
    const { enrollment } = learnContextOf(request);
    const params = parse(articleParamsSchema, request.params);
    const removed = await services.articles.remove(
      user._id,
      enrollment.language,
      ObjectId.createFromHexString(params.id),
    );
    if (!removed) throw new AppError("not_found", articleNotFoundMessage);
    return reply.code(204).send();
  });

  app.get(
    wordRoute,
    { config: aiRateLimit },
    async (request): Promise<WordLookup> => {
      const { user } = sessionOf(request);
      const { enrollment } = learnContextOf(request);
      const params = parse(wordParamsSchema, request.params);
      const lexeme = await services.lexemes.findById(
        enrollment.language,
        ObjectId.createFromHexString(params.lexemeId),
      );
      if (lexeme === null) throw new AppError("not_found", wordNotFoundMessage);
      const [item] = await services.learnerItems.findByLexemeIds(
        user._id,
        enrollment.language,
        [lexeme._id],
      );
      const glosses = await services.glosses.fill(user, [lexeme], (failure) => {
        request.log.warn(failure, "words: gloss unavailable");
      });
      return wordLookupSchema.parse({
        lexemeId: lexeme._id.toHexString(),
        lemma: lexeme.lemma,
        pos: lexeme.pos,
        gloss: glosses.get(lexeme._id.toHexString()) ?? null,
        status: statusOf(item, lexeme.rank, enrollment, new Date()),
      });
    },
  );

  app.post(itemsRoute, async (request, reply): Promise<LearnItem> => {
    const { user } = sessionOf(request);
    const { enrollment } = learnContextOf(request);
    const body = parse(learnItemCreateSchema, request.body);
    const lexeme = await services.lexemes.findById(
      enrollment.language,
      ObjectId.createFromHexString(body.lexemeId),
    );
    if (lexeme === null) throw new AppError("not_found", wordNotFoundMessage);
    const now = new Date();
    const result = await services.learnerItems.createForLexeme(user._id, {
      language: enrollment.language,
      lexemeId: lexeme._id,
      source: "article",
      fsrs: newCard(now),
    });
    const item = result.ok ? result.value : result.existing;
    const status = statusOf(item, lexeme.rank, enrollment, now);
    void reply.code(result.ok ? 201 : 200);
    return learnItemSchema.parse({
      itemId: item._id.toHexString(),
      lexemeId: lexeme._id.toHexString(),
      // An item is never `unknown`; the engine decides between the other two.
      status: status === "unknown" ? "learning" : status,
    });
  });

  await Promise.resolve();
};
