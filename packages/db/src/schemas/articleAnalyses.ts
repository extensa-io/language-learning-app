import { z } from "zod";
import { languageCodeValueSchema, posValueSchema } from "./values.ts";
import { lemmaValueSchema } from "./lexemes.ts";

export const articleAnalysesCollection = "articleAnalyses";

/**
 * sha256 of the language code, a newline and the normalized text, as 64 lowercase
 * hex characters. Including the language keeps identical text in two languages
 * from sharing an analysis.
 */
export const contentHashSchema = z.string().regex(/^[0-9a-f]{64}$/);

const spanShape = {
  start: z.number().int().min(0),
  end: z.number().int().min(1),
};

/**
 * Lemmatizer output for one normalized text, shared by every owner of that text.
 * Keyed by the content hash; holds no user data and is reached only through an
 * article the requester owns.
 */
export const articleAnalysisDocumentSchema = z.object({
  _id: contentHashSchema,
  language: languageCodeValueSchema,
  tokens: z.array(
    z.strictObject({
      ...spanShape,
      lemma: z.string().min(1),
      pos: posValueSchema,
      isAlpha: z.boolean(),
    }),
  ),
  sentences: z.array(z.strictObject(spanShape)),
  /** Occurrences per `(lemma, pos)` of alphabetic tokens. */
  lemmaCounts: z.array(
    z.strictObject({
      lemma: lemmaValueSchema,
      pos: posValueSchema,
      count: z.number().int().min(1),
    }),
  ),
  wordCount: z.number().int().min(0),
  createdAt: z.date(),
});

export type ArticleAnalysisDocument = z.infer<
  typeof articleAnalysisDocumentSchema
>;
