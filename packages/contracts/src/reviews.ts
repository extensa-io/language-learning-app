import { z } from "zod";
import { objectIdSchema, timestampSchema } from "./ids.ts";
import { posSchema } from "./pos.ts";

export const reviewQueueRoute = "/api/learn/:lang/reviews/queue";
export const reviewsRoute = "/api/learn/:lang/reviews";
export const reviewQueuePath = (language: string): string =>
  `/api/learn/${language}/reviews/queue`;
export const reviewsPath = (language: string): string =>
  `/api/learn/${language}/reviews`;

export const reviewQueueMaxLimit = 50;
export const reviewQueueDefaultLimit = 20;

export const reviewQueueQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(reviewQueueMaxLimit)
    .default(reviewQueueDefaultLimit),
});

export type ReviewQueueQuery = z.infer<typeof reviewQueueQuerySchema>;

/** `isNew` cards have no learner item yet: it is created on the first answer. */
export const reviewCardSchema = z
  .object({
    itemId: objectIdSchema.nullable(),
    lexemeId: objectIdSchema,
    lemma: z.string().min(1).max(100),
    pos: posSchema,
    gloss: z.string().min(1).max(200).nullable(),
    isNew: z.boolean(),
  })
  .refine((card) => card.isNew === (card.itemId === null), {
    error: "A card is new exactly when it has no item id.",
    path: ["itemId"],
  });

export type ReviewCard = z.infer<typeof reviewCardSchema>;

export const reviewQueueSchema = z.object({
  cards: z.array(reviewCardSchema).max(reviewQueueMaxLimit),
});

export type ReviewQueue = z.infer<typeof reviewQueueSchema>;

export const ratingSchema = z.enum(["again", "hard", "good", "easy"]);

export type Rating = z.infer<typeof ratingSchema>;

/** Identify the card by `itemId` (existing item) or `lexemeId` (new card), never both. */
export const reviewAnswerSchema = z
  .object({
    itemId: objectIdSchema.optional(),
    lexemeId: objectIdSchema.optional(),
    rating: ratingSchema,
    latencyMs: z.number().int().min(0).max(3_600_000),
  })
  .refine(
    (answer) =>
      (answer.itemId === undefined) !== (answer.lexemeId === undefined),
    {
      error: "Send exactly one of itemId or lexemeId.",
      path: ["itemId"],
    },
  );

export type ReviewAnswer = z.infer<typeof reviewAnswerSchema>;

export const reviewResultSchema = z.object({
  itemId: objectIdSchema,
  /** When the engine next schedules the card. Computed only by the FSRS engine. */
  due: timestampSchema,
});

export type ReviewResult = z.infer<typeof reviewResultSchema>;
