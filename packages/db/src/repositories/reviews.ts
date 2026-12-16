import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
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

const dayCountSchema = z.object({
  _id: z.iso.date(),
  count: z.number().int().min(0),
});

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

    /**
     * The user's event counts in `language` per UTC day (`YYYY-MM-DD`) for events
     * at or after `since` and before `until`. Days without events are absent.
     */
    countByUtcDay: async (
      userId: ObjectId,
      language: string,
      since: Date,
      until: Date,
    ): Promise<Map<string, number>> => {
      const docs = await reviews
        .aggregate([
          {
            $match: {
              "meta.userId": userId,
              "meta.language": language,
              ts: { $gte: since, $lt: until },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$ts",
                  timezone: "UTC",
                },
              },
              count: { $sum: 1 },
            },
          },
        ])
        .toArray();
      return new Map(
        docs.map((doc) => {
          const { _id, count } = dayCountSchema.parse(doc);
          return [_id, count];
        }),
      );
    },
  };
};

export type ReviewsRepository = ReturnType<typeof createReviewsRepository>;
