import { z } from "zod";

// Stored value sets. `packages/db` does not depend on `@parlot/contracts`, so these
// mirror the contract enums; a server test asserts that they stay identical.

/** BCP 47 language with region, for example `es-ES`. */
export const languageCodeValueSchema = z.string().regex(/^[a-z]{2}-[A-Z]{2}$/);

/** spaCy universal part-of-speech tags, including `SPACE`. */
export const posValueSchema = z.enum([
  "ADJ",
  "ADP",
  "ADV",
  "AUX",
  "CCONJ",
  "DET",
  "INTJ",
  "NOUN",
  "NUM",
  "PART",
  "PRON",
  "PROPN",
  "PUNCT",
  "SCONJ",
  "SPACE",
  "SYM",
  "VERB",
  "X",
]);

export type PosValue = z.infer<typeof posValueSchema>;

/** Levels a learner can start at. */
export const cefrLevelValueSchema = z.enum(["A1", "A2", "B1", "B2", "C1"]);

export type CefrLevelValue = z.infer<typeof cefrLevelValueSchema>;

export const learningPathValueSchema = z.enum(["beginner", "reader"]);

export type LearningPathValue = z.infer<typeof learningPathValueSchema>;

export const ratingValueSchema = z.enum(["again", "hard", "good", "easy"]);

export type RatingValue = z.infer<typeof ratingValueSchema>;

export const articleSourceValueSchema = z.enum(["feed", "link", "text"]);

/** Longest stored article text and title, matching the contract limits. */
export const articleTextMaxChars = 50_000;
export const articleTitleMaxChars = 200;
