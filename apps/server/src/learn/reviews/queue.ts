import type { FastifyPluginAsync } from "fastify";
import {
  reviewQueueQuerySchema,
  reviewQueueRoute,
  reviewQueueSchema,
  type ReviewCard,
  type ReviewQueue,
} from "@parlot/contracts";
import type { LexemeDocument } from "@parlot/db";
import { AppError, invalidRequestMessage } from "../../errors.ts";
import { aiRateLimit } from "../../lib/rate-limits.ts";
import { sessionOf } from "../../me/session.ts";
import { learnContextOf, type LearnServices } from "../routes.ts";
import { startOfUtcDay } from "./days.ts";

/**
 * `GET /api/learn/:lang/reviews/queue`: due items by due time, then new lexemes by
 * rank above the baseline, up to the daily new-word limit for the UTC day. New
 * words count against the limit once the learner answers them (`source: review`).
 */
export const queueRoutes: FastifyPluginAsync<LearnServices> = async (
  app,
  { learnerItems, lexemes, glosses },
) => {
  app.get(
    reviewQueueRoute,
    { config: aiRateLimit },
    async (request): Promise<ReviewQueue> => {
      const query = reviewQueueQuerySchema.safeParse(request.query);
      if (!query.success)
        throw new AppError("validation_error", invalidRequestMessage);
      const { limit } = query.data;
      const { user } = sessionOf(request);
      const { language, enrollment } = learnContextOf(request);
      const now = new Date();

      const due = await learnerItems.listDue(
        user._id,
        language._id,
        now,
        limit,
      );
      const introducedToday = await learnerItems.countCreatedSince(
        user._id,
        language._id,
        "review",
        startOfUtcDay(now),
      );
      const newSlots = Math.min(
        limit - due.length,
        Math.max(0, enrollment.dailyNewLimit - introducedToday),
      );
      const fresh =
        newSlots > 0
          ? await lexemes.nextNew(
              language._id,
              enrollment.baselineRank,
              await learnerItems.lexemeIds(user._id, language._id),
              newSlots,
            )
          : [];

      const dueLexemes = new Map(
        (
          await lexemes.findByIds(
            language._id,
            due.map((item) => item.itemId),
          )
        ).map((lexeme) => [lexeme._id.toHexString(), lexeme]),
      );
      const dueCards = due.flatMap((item) => {
        const lexeme = dueLexemes.get(item.itemId.toHexString());
        return lexeme === undefined ? [] : [{ itemId: item._id, lexeme }];
      });

      const shown: LexemeDocument[] = [
        ...dueCards.map((card) => card.lexeme),
        ...fresh,
      ];
      const glossByLexeme = await glosses.fill(user, shown, (failure) => {
        request.log.warn(failure, "review queue: glosses unavailable");
      });
      const card = (
        lexeme: LexemeDocument,
        itemId: string | null,
      ): ReviewCard => ({
        itemId,
        lexemeId: lexeme._id.toHexString(),
        lemma: lexeme.lemma,
        pos: lexeme.pos,
        gloss: glossByLexeme.get(lexeme._id.toHexString()) ?? null,
        isNew: itemId === null,
      });

      return reviewQueueSchema.parse({
        cards: [
          ...dueCards.map(({ itemId, lexeme }) =>
            card(lexeme, itemId.toHexString()),
          ),
          ...fresh.map((lexeme) => card(lexeme, null)),
        ],
      });
    },
  );

  await Promise.resolve();
};
