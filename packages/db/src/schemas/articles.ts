import { ObjectId } from "mongodb";
import { z } from "zod";
import {
  articleSourceValueSchema,
  articleTextMaxChars,
  articleTitleMaxChars,
  languageCodeValueSchema,
} from "./values.ts";
import { contentHashSchema } from "./articleAnalyses.ts";

export const articlesCollection = "articles";

/** A learner's article. `analysisId` is the content hash of its shared analysis. */
export const articleDocumentSchema = z.object({
  _id: z.instanceof(ObjectId),
  userId: z.instanceof(ObjectId),
  language: languageCodeValueSchema,
  source: articleSourceValueSchema,
  url: z.url().nullable(),
  title: z.string().min(1).max(articleTitleMaxChars),
  text: z.string().min(1).max(articleTextMaxChars),
  contentHash: contentHashSchema,
  analysisId: contentHashSchema,
  createdAt: z.date(),
});

export type ArticleDocument = z.infer<typeof articleDocumentSchema>;
