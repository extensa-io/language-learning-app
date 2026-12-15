import { ObjectId } from "mongodb";
import { z } from "zod";
import { languageCodeValueSchema } from "./values.ts";

export const learnerItemsCollection = "learnerItems";

export const learnerItemKindSchema = z.enum(["lexeme", "grammar"]);
export const learnerItemSourceSchema = z.enum([
  "placement",
  "article",
  "lesson",
  "review",
]);

export type LearnerItemSource = z.infer<typeof learnerItemSourceSchema>;

/**
 * ts-fsrs card state, stored as the engine returns it. `state` is the ts-fsrs
 * `State` enum: 0 new, 1 learning, 2 review, 3 relearning.
 */
export const fsrsCardSchema = z.strictObject({
  due: z.date(),
  stability: z.number().min(0),
  difficulty: z.number().min(0),
  scheduled_days: z.number().int().min(0),
  learning_steps: z.number().int().min(0),
  reps: z.number().int().min(0),
  lapses: z.number().int().min(0),
  state: z.number().int().min(0).max(3),
  last_review: z.date().optional(),
});

export type FsrsCard = z.infer<typeof fsrsCardSchema>;

/** Something a learner is learning; `itemId` is the lexeme (or grammar point) id. */
export const learnerItemDocumentSchema = z.object({
  _id: z.instanceof(ObjectId),
  userId: z.instanceof(ObjectId),
  language: languageCodeValueSchema,
  kind: learnerItemKindSchema,
  itemId: z.instanceof(ObjectId),
  source: learnerItemSourceSchema,
  fsrs: fsrsCardSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type LearnerItemDocument = z.infer<typeof learnerItemDocumentSchema>;
