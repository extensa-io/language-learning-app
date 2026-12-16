import type { FastifyPluginAsync } from "fastify";
import { ObjectId } from "mongodb";
import {
  reviewAnswerSchema,
  reviewResultSchema,
  reviewsRoute,
  type ReviewResult,
} from "@parlot/contracts";
import type { LearnerItemDocument, UserDocument } from "@parlot/db";
import { applyRating, newCard } from "@parlot/engine";
import {
  AppError,
  invalidRequestMessage,
  notFoundMessage,
} from "../../errors.ts";
import { sessionOf } from "../../me/session.ts";
import { learnContextOf, type LearnServices } from "../routes.ts";
import { engineCard } from "./cards.ts";

/**
 * `POST /api/learn/:lang/reviews`: applies the rating with the FSRS engine,
 * stores the card and writes one review event. A new card's first answer creates
 * its item (`source: review`); an existing item for that lexeme is reused.
 */
export type AnswerServices = Pick<
  LearnServices,
  "learnerItems" | "lexemes" | "reviews"
>;

export const answerRoutes: FastifyPluginAsync<AnswerServices> = async (
  app,
  { learnerItems, lexemes, reviews },
) => {
  const itemForLexeme = async (
    user: UserDocument,
    language: string,
    lexemeId: ObjectId,
    now: Date,
  ): Promise<LearnerItemDocument> => {
    const lexeme = await lexemes.findById(language, lexemeId);
    if (lexeme === null) throw new AppError("not_found", notFoundMessage);
    const [existing] = await learnerItems.findByLexemeIds(user._id, language, [
      lexeme._id,
    ]);
    if (existing !== undefined) return existing;
    const created = await learnerItems.createForLexeme(user._id, {
      language,
      lexemeId: lexeme._id,
      source: "review",
      fsrs: newCard(now),
    });
    // A concurrent first answer created it: rate the stored item.
    return created.ok ? created.value : created.existing;
  };

  app.post(reviewsRoute, async (request): Promise<ReviewResult> => {
    const body = reviewAnswerSchema.safeParse(request.body);
    if (!body.success)
      throw new AppError("validation_error", invalidRequestMessage);
    const { user } = sessionOf(request);
    const { language } = learnContextOf(request);
    const { itemId, lexemeId, rating, latencyMs } = body.data;
    const now = new Date();

    const item =
      itemId !== undefined
        ? await learnerItems.findById(
            user._id,
            language._id,
            ObjectId.createFromHexString(itemId),
          )
        : lexemeId !== undefined
          ? await itemForLexeme(
              user,
              language._id,
              ObjectId.createFromHexString(lexemeId),
              now,
            )
          : null;
    if (item === null) throw new AppError("not_found", notFoundMessage);

    const updated = await learnerItems.updateCard(
      user._id,
      item._id,
      applyRating(engineCard(item.fsrs), rating, now),
    );
    if (updated === null) throw new AppError("not_found", notFoundMessage);
    try {
      await reviews.record(user._id, {
        language: language._id,
        itemId: updated._id,
        rating,
        latencyMs,
        ts: now,
      });
    } catch (error) {
      // Review events live in a time-series collection, which cannot join a
      // transaction: undo the card update so neither write stays alone.
      const restored = await learnerItems
        .restoreCard(user._id, updated._id, item.fsrs, updated.updatedAt)
        .catch(() => false);
      if (!restored)
        request.log.error(
          { itemId: updated._id.toHexString() },
          "review answer: card update kept without its review event",
        );
      throw error;
    }
    return reviewResultSchema.parse({
      itemId: updated._id.toHexString(),
      due: updated.fsrs.due.toISOString(),
    });
  });

  await Promise.resolve();
};
