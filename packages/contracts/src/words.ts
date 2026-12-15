import { z } from "zod";
import { objectIdSchema } from "./ids.ts";
import { languageCodeSchema } from "./languages.ts";
import { posSchema } from "./pos.ts";

export const wordRoute = "/api/learn/:lang/words/:lexemeId";
export const itemsRoute = "/api/learn/:lang/items";
export const wordPath = (language: string, lexemeId: string): string =>
  `/api/learn/${language}/words/${lexemeId}`;
export const itemsPath = (language: string): string =>
  `/api/learn/${language}/items`;

/** How the learner's items treat a word. `unknown` means no item and above their baseline. */
export const tokenStatusSchema = z.enum([
  "known",
  "learning",
  "unknown",
  "ignored",
]);

export type TokenStatus = z.infer<typeof tokenStatusSchema>;

export const wordParamsSchema = z.object({
  lang: languageCodeSchema,
  lexemeId: objectIdSchema,
});

export type WordParams = z.infer<typeof wordParamsSchema>;

export const wordLookupSchema = z.object({
  lexemeId: objectIdSchema,
  lemma: z.string().min(1).max(100),
  pos: posSchema,
  /** `null` when no gloss could be generated; the feature keeps working. */
  gloss: z.string().min(1).max(200).nullable(),
  status: tokenStatusSchema,
});

export type WordLookup = z.infer<typeof wordLookupSchema>;

export const learnItemCreateSchema = z.object({ lexemeId: objectIdSchema });

export type LearnItemCreate = z.infer<typeof learnItemCreateSchema>;

export const learnItemSchema = z.object({
  itemId: objectIdSchema,
  lexemeId: objectIdSchema,
  status: z.enum(["learning", "known"]),
});

export type LearnItem = z.infer<typeof learnItemSchema>;
