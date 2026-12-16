import { ObjectId } from "mongodb";
import { z } from "zod";
import {
  cefrLevelValueSchema,
  languageCodeValueSchema,
  learningPathValueSchema,
} from "./values.ts";

export const enrollmentsCollection = "enrollments";

/** New words a learner sees per UTC day unless their enrollment says otherwise. */
export const defaultDailyNewLimit = 10;

/**
 * A learner's enrollment in one language. Lemmas ranked at or below
 * `baselineRank` count as known without an item.
 */
export const enrollmentDocumentSchema = z.object({
  _id: z.instanceof(ObjectId),
  userId: z.instanceof(ObjectId),
  language: languageCodeValueSchema,
  level: cefrLevelValueSchema,
  path: learningPathValueSchema,
  baselineRank: z.number().int().min(0),
  dailyNewLimit: z.number().int().min(0).max(100),
  placementCompletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type EnrollmentDocument = z.infer<typeof enrollmentDocumentSchema>;
