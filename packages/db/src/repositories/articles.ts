import { MongoServerError, ObjectId, type Db } from "mongodb";
import {
  articleDocumentSchema,
  articlesCollection,
  type ArticleDocument,
} from "../schemas/articles.ts";

export type NewArticle = Pick<
  ArticleDocument,
  "language" | "source" | "url" | "title" | "text" | "contentHash"
>;

export type CreateArticleResult =
  | { readonly ok: true; readonly value: ArticleDocument }
  | {
      readonly ok: false;
      readonly error: "conflict";
      /** The user's existing article with the same content hash. */
      readonly existing: ArticleDocument;
    };

const duplicateKeyCode = 11000;

const parseArticle = (doc: unknown): ArticleDocument =>
  articleDocumentSchema.parse(doc);

/**
 * The user-owned `articles` collection. Every function takes the owner's id first,
 * taken from the verified session, and filters on it.
 */
export const createArticlesRepository = (db: Db) => {
  const articles = db.collection(articlesCollection);

  const findByHash = async (
    userId: ObjectId,
    contentHash: string,
  ): Promise<ArticleDocument | null> => {
    const doc = await articles.findOne({ userId, contentHash });
    return doc === null ? null : parseArticle(doc);
  };

  return {
    findByHash,

    /** Stores the article; the same text twice for one user is a `conflict`. */
    create: async (
      userId: ObjectId,
      input: NewArticle,
    ): Promise<CreateArticleResult> => {
      const article = parseArticle({
        _id: new ObjectId(),
        userId,
        ...input,
        analysisId: input.contentHash,
        createdAt: new Date(),
      });
      try {
        await articles.insertOne({ ...article });
        return { ok: true, value: article };
      } catch (error) {
        if (
          !(error instanceof MongoServerError) ||
          error.code !== duplicateKeyCode
        )
          throw error;
        const existing = await findByHash(userId, input.contentHash);
        if (existing === null) throw error;
        return { ok: false, error: "conflict", existing };
      }
    },

    findById: async (
      userId: ObjectId,
      language: string,
      id: ObjectId,
    ): Promise<ArticleDocument | null> => {
      const doc = await articles.findOne({ _id: id, userId, language });
      return doc === null ? null : parseArticle(doc);
    },

    /** The user's articles in `language`, newest first. */
    listRecent: async (
      userId: ObjectId,
      language: string,
      limit: number,
    ): Promise<ArticleDocument[]> => {
      const docs = await articles
        .find({ userId, language })
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit)
        .toArray();
      return docs.map(parseArticle);
    },

    /** Deletes the user's article; `false` when there was none to delete. */
    remove: async (
      userId: ObjectId,
      language: string,
      id: ObjectId,
    ): Promise<boolean> => {
      const result = await articles.deleteOne({ _id: id, userId, language });
      return result.deletedCount === 1;
    },
  };
};

export type ArticlesRepository = ReturnType<typeof createArticlesRepository>;
