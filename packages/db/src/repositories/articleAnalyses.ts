import type { Db } from "mongodb";
import {
  articleAnalysesCollection,
  articleAnalysisDocumentSchema,
  type ArticleAnalysisDocument,
} from "../schemas/articleAnalyses.ts";

/**
 * The shared `articleAnalyses` cache, keyed by content hash. Callers reach an
 * analysis only through an article the requester owns (`article.analysisId`).
 */
export const createArticleAnalysesRepository = (db: Db) => {
  const analyses = db.collection<{ _id: string }>(articleAnalysesCollection);

  return {
    findById: async (
      contentHash: string,
    ): Promise<ArticleAnalysisDocument | null> => {
      const doc = await analyses.findOne({ _id: contentHash });
      return doc === null ? null : articleAnalysisDocumentSchema.parse(doc);
    },

    /** Analyses for these content hashes, in no particular order. */
    findByIds: async (
      contentHashes: readonly string[],
    ): Promise<ArticleAnalysisDocument[]> => {
      if (contentHashes.length === 0) return [];
      const docs = await analyses
        .find({ _id: { $in: [...contentHashes] } })
        .toArray();
      return docs.map((doc) => articleAnalysisDocumentSchema.parse(doc));
    },

    /** Stores the analysis unless one exists for the hash; returns the stored one. */
    saveIfAbsent: async (
      analysis: ArticleAnalysisDocument,
    ): Promise<ArticleAnalysisDocument> => {
      const parsed = articleAnalysisDocumentSchema.parse(analysis);
      const { _id, ...fields } = parsed;
      const doc = await analyses.findOneAndUpdate(
        { _id },
        { $setOnInsert: fields },
        { upsert: true, returnDocument: "after" },
      );
      return articleAnalysisDocumentSchema.parse(doc);
    },
  };
};

export type ArticleAnalysesRepository = ReturnType<
  typeof createArticleAnalysesRepository
>;
