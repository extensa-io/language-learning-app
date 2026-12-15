import { ObjectId, type Db } from "mongodb";
import {
  reviewEventDocumentSchema,
  reviewsCollection,
  type ReviewEventDocument,
} from "../schemas/reviews.ts";
import type { RatingValue } from "../schemas/values.ts";

export type NewReviewEvent = {
  readonly language: string;
  readonly itemId: ObjectId;
  readonly rating: RatingValue;
  readonly latencyMs: number;
  /** Defaults to now. */
  readonly ts?: Date;
};

const parseEvent = (doc: unknown): ReviewEventDocument =>
  reviewEventDocumentSchema.parse(doc);

/**
 * The `reviews` time-series of answered reviews. The owner is `meta.userId`;
 * every function takes it first, from the verified session, and filters on it.
 */
export const createReviewsRepository = (db: Db) => {
  const reviews = db.collection(reviewsCollection);

  return {
    /** Writes one flashcard review event. */
    record: async (
      userId: ObjectId,
      input: NewReviewEvent,
    ): Promise<ReviewEventDocument> => {
      const event = parseEvent({
        _id: new ObjectId(),
        ts: input.ts ?? new Date(),
        meta: { userId, language: input.language },
        itemId: input.itemId,
        kind: "lexeme",
        rating: input.rating,
        latencyMs: input.latencyMs,
      });
      await reviews.insertOne({ ...event });
      return event;
    },

    /** The user's events in `language` at or after `since`, oldest first. */
    listSince: async (
      userId: ObjectId,
      language: string,
      since: Date,
    ): Promise<ReviewEventDocument[]> => {
      const docs = await reviews
        .find({
          "meta.userId": userId,
          "meta.language": language,
          ts: { $gte: since },
        })
        .sort({ ts: 1 })
        .toArray();
      return docs.map(parseEvent);
    },
  };
};

export type ReviewsRepository = ReturnType<typeof createReviewsRepository>;
