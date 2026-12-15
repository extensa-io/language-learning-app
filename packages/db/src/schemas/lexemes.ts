import { ObjectId } from "mongodb";
import { z } from "zod";
import { languageCodeValueSchema, posValueSchema } from "./values.ts";

export const lexemesCollection = "lexemes";

export const cefrBandSchema = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);

export type CefrBand = z.infer<typeof cefrBandSchema>;

export const lemmaValueSchema = z.string().min(1).max(100);

/** A cached English gloss. Shared across users, so it records no requester. */
export const glossCacheSchema = z.strictObject({
  text: z.string().min(1).max(200),
  model: z.string().min(1).max(100),
  generatedAt: z.date(),
});

export type GlossCache = z.infer<typeof glossCacheSchema>;

/** A lemma of a language with its frequency rank. Identity is `(language, lemma, pos)`. */
export const lexemeDocumentSchema = z.object({
  _id: z.instanceof(ObjectId),
  language: languageCodeValueSchema,
  lemma: lemmaValueSchema,
  pos: posValueSchema,
  rank: z.number().int().min(1),
  cefrBand: cefrBandSchema,
  glosses: z.strictObject({ en: glossCacheSchema.optional() }),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type LexemeDocument = z.infer<typeof lexemeDocumentSchema>;
