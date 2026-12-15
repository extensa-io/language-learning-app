import { ObjectId, type Db } from "mongodb";
import {
  lexemeDocumentSchema,
  lexemesCollection,
  type GlossCache,
  type LexemeDocument,
} from "../schemas/lexemes.ts";
import type { PosValue } from "../schemas/values.ts";

export type LexemeKey = { readonly lemma: string; readonly pos: PosValue };

const parseLexeme = (doc: unknown): LexemeDocument =>
  lexemeDocumentSchema.parse(doc);

/** The shared `lexemes` collection. Every lookup is scoped to one language. */
export const createLexemesRepository = (db: Db) => {
  const lexemes = db.collection(lexemesCollection);

  return {
    findById: async (
      language: string,
      id: ObjectId,
    ): Promise<LexemeDocument | null> => {
      const doc = await lexemes.findOne({ _id: id, language });
      return doc === null ? null : parseLexeme(doc);
    },

    /** Lexemes with these ids in `language`, in no particular order. */
    findByIds: async (
      language: string,
      ids: readonly ObjectId[],
    ): Promise<LexemeDocument[]> => {
      if (ids.length === 0) return [];
      const docs = await lexemes
        .find({ language, _id: { $in: [...ids] } })
        .toArray();
      return docs.map(parseLexeme);
    },

    /** Lexemes matching any `(lemma, pos)` key; keys missing from the lexicon are absent. */
    findByKeys: async (
      language: string,
      keys: readonly LexemeKey[],
    ): Promise<LexemeDocument[]> => {
      if (keys.length === 0) return [];
      const docs = await lexemes
        .find({
          language,
          $or: keys.map(({ lemma, pos }) => ({ lemma, pos })),
        })
        .toArray();
      return docs.map(parseLexeme);
    },

    /**
     * The lowest-ranked lexemes above `aboveRank`, skipping `excludeIds` (lexemes the
     * learner already has an item for), ordered by rank.
     */
    nextNew: async (
      language: string,
      aboveRank: number,
      excludeIds: readonly ObjectId[],
      limit: number,
    ): Promise<LexemeDocument[]> => {
      if (limit <= 0) return [];
      const docs = await lexemes
        .find({
          language,
          rank: { $gt: aboveRank },
          ...(excludeIds.length === 0
            ? {}
            : { _id: { $nin: [...excludeIds] } }),
        })
        .sort({ rank: 1 })
        .limit(limit)
        .toArray();
      return docs.map(parseLexeme);
    },

    /** Stores the English gloss. Only the gloss text and model are written: no user data. */
    setEnglishGloss: async (id: ObjectId, gloss: GlossCache): Promise<void> => {
      await lexemes.updateOne(
        { _id: id },
        { $set: { "glosses.en": gloss, updatedAt: new Date() } },
      );
    },
  };
};

export type LexemesRepository = ReturnType<typeof createLexemesRepository>;
