import { z } from "zod";

export const progressRoute = "/api/learn/:lang/progress";
export const progressPath = (language: string): string =>
  `/api/learn/${language}/progress`;

const countSchema = z.number().int().min(0);

/** UTC calendar day, `YYYY-MM-DD`. */
export const utcDaySchema = z.iso.date();

export const progressSummarySchema = z.object({
  counts: z.object({ learning: countSchema, known: countSchema }),
  dueToday: countSchema,
  estimatedKnownWords: countSchema,
  /** Exactly seven entries, oldest first, ending with today (UTC). */
  reviewsLast7Days: z
    .array(z.object({ day: utcDaySchema, count: countSchema }))
    .length(7),
});

export type ProgressSummary = z.infer<typeof progressSummarySchema>;
