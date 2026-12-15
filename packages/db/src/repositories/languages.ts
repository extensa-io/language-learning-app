import type { Db } from "mongodb";
import {
  languageDocumentSchema,
  languagesCollection,
  type LanguageDocument,
} from "../schemas/languages.ts";

/** The shared `languages` registry. */
export const createLanguagesRepository = (db: Db) => {
  const languages = db.collection<{ _id: string }>(languagesCollection);

  return {
    /** Enabled languages, sorted by name. */
    listEnabled: async (): Promise<LanguageDocument[]> => {
      const docs = await languages
        .find({ enabled: true })
        .sort({ name: 1 })
        .toArray();
      return docs.map((doc) => languageDocumentSchema.parse(doc));
    },

    /** The language if it exists and is enabled. */
    findEnabled: async (code: string): Promise<LanguageDocument | null> => {
      const doc = await languages.findOne({ _id: code, enabled: true });
      return doc === null ? null : languageDocumentSchema.parse(doc);
    },
  };
};

export type LanguagesRepository = ReturnType<typeof createLanguagesRepository>;
