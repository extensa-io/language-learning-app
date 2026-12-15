import { ObjectId } from "mongodb";
import { z } from "zod";
import { languageCodeValueSchema, ratingValueSchema } from "./values.ts";
import { learnerItemKindSchema } from "./learnerItems.ts";

/** Time-series collection of review events; created by `pnpm db:migrate`. */
export const reviewsCollection = "reviews";

export const reviewsTimeSeries = {
  timeField: "ts",
  metaField: "meta",
  granularity: "hours",
} as const;

export const reviewVerdictSchema = z.enum(["correct", "minor_error", "wrong"]);

/** One answered review. The owner lives in `meta.userId`. */
export const reviewEventDocumentSchema = z.object({
  _id: z.instanceof(ObjectId),
  ts: z.date(),
  meta: z.strictObject({
    userId: z.instanceof(ObjectId),
    language: languageCodeValueSchema,
  }),
  itemId: z.instanceof(ObjectId),
  kind: learnerItemKindSchema,
  rating: ratingValueSchema,
  verdict: reviewVerdictSchema.optional(),
  exerciseType: z.string().min(1).max(40).optional(),
  latencyMs: z.number().int().min(0).max(3_600_000),
});

export type ReviewEventDocument = z.infer<typeof reviewEventDocumentSchema>;
