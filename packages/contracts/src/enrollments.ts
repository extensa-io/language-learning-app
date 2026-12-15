import { z } from "zod";
import { languageCodeSchema } from "./languages.ts";
import { timestampSchema } from "./ids.ts";

export const enrollmentsPath = "/api/enrollments";

/** The level a learner chooses to start at. */
export const cefrLevelSchema = z.enum(["A1", "A2", "B1", "B2", "C1"]);

export type CefrLevel = z.infer<typeof cefrLevelSchema>;

export const learningPathSchema = z.enum(["beginner", "reader"]);

export type LearningPath = z.infer<typeof learningPathSchema>;

export const enrollmentCreateSchema = z.object({
  language: languageCodeSchema,
  level: cefrLevelSchema,
});

export type EnrollmentCreate = z.infer<typeof enrollmentCreateSchema>;

export const enrollmentSchema = z.object({
  language: languageCodeSchema,
  level: cefrLevelSchema,
  path: learningPathSchema,
  /** `null` until placement is completed; always `null` in the hackathon cut. */
  placementCompletedAt: timestampSchema.nullable(),
});

export type Enrollment = z.infer<typeof enrollmentSchema>;

export const enrollmentListResponseSchema = z.object({
  enrollments: z.array(enrollmentSchema),
});

export type EnrollmentListResponse = z.infer<
  typeof enrollmentListResponseSchema
>;
