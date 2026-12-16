import { MongoServerError, ObjectId, type Db } from "mongodb";
import {
  fsrsCardSchema,
  learnerItemDocumentSchema,
  learnerItemsCollection,
  type FsrsCard,
  type LearnerItemDocument,
  type LearnerItemSource,
} from "../schemas/learnerItems.ts";

export type NewLexemeItem = {
  readonly language: string;
  readonly lexemeId: ObjectId;
  readonly source: LearnerItemSource;
  readonly fsrs: FsrsCard;
};

export type CreateItemResult =
  | { readonly ok: true; readonly value: LearnerItemDocument }
  | {
      readonly ok: false;
      readonly error: "conflict";
      /** The user's existing item for the same lexeme. */
      readonly existing: LearnerItemDocument;
    };

const duplicateKeyCode = 11000;

const parseItem = (doc: unknown): LearnerItemDocument =>
  learnerItemDocumentSchema.parse(doc);

const lexemeIdSchema = learnerItemDocumentSchema.pick({ itemId: true });

/**
 * The user-owned `learnerItems` collection. Every function takes the owner's id
 * first, taken from the verified session, and filters on it.
 */
export const createLearnerItemsRepository = (db: Db) => {
  const items = db.collection(learnerItemsCollection);

  const findLexemeItem = async (
    userId: ObjectId,
    lexemeId: ObjectId,
  ): Promise<LearnerItemDocument | null> => {
    const doc = await items.findOne({
      userId,
      kind: "lexeme",
      itemId: lexemeId,
    });
    return doc === null ? null : parseItem(doc);
  };

  return {
    /**
     * Creates the user's item for a lexeme. If one already exists (including a
     * concurrent create), returns `conflict` with the existing item.
     */
    createForLexeme: async (
      userId: ObjectId,
      input: NewLexemeItem,
    ): Promise<CreateItemResult> => {
      const now = new Date();
      const item = parseItem({
        _id: new ObjectId(),
        userId,
        language: input.language,
        kind: "lexeme",
        itemId: input.lexemeId,
        source: input.source,
        fsrs: input.fsrs,
        createdAt: now,
        updatedAt: now,
      });
      try {
        // A new ts-fsrs card has `last_review: undefined`; store it as absent, not null.
        await items.insertOne({ ...item }, { ignoreUndefined: true });
        return { ok: true, value: item };
      } catch (error) {
        if (
          !(error instanceof MongoServerError) ||
          error.code !== duplicateKeyCode
        )
          throw error;
        const existing = await findLexemeItem(userId, input.lexemeId);
        if (existing === null) throw error;
        return { ok: false, error: "conflict", existing };
      }
    },

    findById: async (
      userId: ObjectId,
      language: string,
      id: ObjectId,
    ): Promise<LearnerItemDocument | null> => {
      const doc = await items.findOne({ _id: id, userId, language });
      return doc === null ? null : parseItem(doc);
    },

    /** The user's lexeme items in `language` for any of these lexemes. */
    findByLexemeIds: async (
      userId: ObjectId,
      language: string,
      lexemeIds: readonly ObjectId[],
    ): Promise<LearnerItemDocument[]> => {
      if (lexemeIds.length === 0) return [];
      const docs = await items
        .find({
          userId,
          language,
          kind: "lexeme",
          itemId: { $in: [...lexemeIds] },
        })
        .toArray();
      return docs.map(parseItem);
    },

    /** The user's lexeme items in `language` due at or before `now`, by due time then id. */
    listDue: async (
      userId: ObjectId,
      language: string,
      now: Date,
      limit: number,
    ): Promise<LearnerItemDocument[]> => {
      if (limit <= 0) return [];
      const docs = await items
        .find({
          userId,
          language,
          kind: "lexeme",
          "fsrs.due": { $lte: now },
        })
        .sort({ "fsrs.due": 1, _id: 1 })
        .limit(limit)
        .toArray();
      return docs.map(parseItem);
    },

    /** How many of the user's items in `language` are due at or before `by`. */
    countDueBy: (
      userId: ObjectId,
      language: string,
      by: Date,
    ): Promise<number> =>
      items.countDocuments({ userId, language, "fsrs.due": { $lte: by } }),

    /** How many items from `source` the user created in `language` at or after `since`. */
    countCreatedSince: (
      userId: ObjectId,
      language: string,
      source: LearnerItemSource,
      since: Date,
    ): Promise<number> =>
      items.countDocuments({
        userId,
        language,
        source,
        createdAt: { $gte: since },
      }),

    /** The lexeme ids the user has an item for in `language`. */
    lexemeIds: async (
      userId: ObjectId,
      language: string,
    ): Promise<ObjectId[]> => {
      const docs = await items
        .find(
          { userId, language, kind: "lexeme" },
          { projection: { _id: 0, itemId: 1 } },
        )
        .toArray();
      return docs.map((doc) => lexemeIdSchema.parse(doc).itemId);
    },

    /** Every one of the user's lexeme items in `language`. */
    listLexemeItems: async (
      userId: ObjectId,
      language: string,
    ): Promise<LearnerItemDocument[]> => {
      const docs = await items
        .find({ userId, language, kind: "lexeme" })
        .toArray();
      return docs.map(parseItem);
    },

    /**
     * Puts back an earlier card state, only if the item is unchanged since
     * `ifUpdatedAt` (no later answer has replaced it). `true` when restored.
     */
    restoreCard: async (
      userId: ObjectId,
      id: ObjectId,
      fsrs: FsrsCard,
      ifUpdatedAt: Date,
    ): Promise<boolean> => {
      const result = await items.updateOne(
        { _id: id, userId, updatedAt: ifUpdatedAt },
        { $set: { fsrs: fsrsCardSchema.parse(fsrs), updatedAt: new Date() } },
        { ignoreUndefined: true },
      );
      return result.modifiedCount === 1;
    },

    /** Replaces the card state of the user's item; `null` when it is not theirs. */
    updateCard: async (
      userId: ObjectId,
      id: ObjectId,
      fsrs: FsrsCard,
    ): Promise<LearnerItemDocument | null> => {
      const doc = await items.findOneAndUpdate(
        { _id: id, userId },
        { $set: { fsrs: fsrsCardSchema.parse(fsrs), updatedAt: new Date() } },
        { returnDocument: "after", ignoreUndefined: true },
      );
      return doc === null ? null : parseItem(doc);
    },
  };
};

export type LearnerItemsRepository = ReturnType<
  typeof createLearnerItemsRepository
>;
