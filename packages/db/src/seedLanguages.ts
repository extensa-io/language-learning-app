import type { Db } from "mongodb";
import {
  languageDocumentSchema,
  languagesCollection,
  type LanguageDocument,
} from "./schemas/languages.ts";

type LanguageSeed = Omit<LanguageDocument, "createdAt" | "updatedAt">;

/**
 * Launch languages. `es-ES`, `pt-PT` and `de-DE` are enabled for reading; the others are
 * registered disabled until their pipelines and lexicons ship.
 */
export const languageSeeds: readonly LanguageSeed[] = [
  {
    _id: "es-ES",
    name: "Spanish",
    nativeName: "Español",
    spacyModel: "es_core_news_sm",
    enabled: true,
    variantRules: [
      {
        forbidden: "computadora",
        preferred: "ordenador",
        note: "Spain uses ordenador.",
      },
      { forbidden: "carro", preferred: "coche", note: "Spain uses coche." },
      { forbidden: "celular", preferred: "móvil", note: "Spain uses móvil." },
      { forbidden: "jugo", preferred: "zumo", note: "Spain uses zumo." },
      {
        forbidden: "manejar",
        preferred: "conducir",
        note: "To drive is conducir in Spain.",
      },
      {
        forbidden: "ustedes",
        preferred: "vosotros",
        note: "Informal plural is vosotros in Spain; ustedes is formal.",
      },
    ],
  },
  {
    _id: "fr-FR",
    name: "French",
    nativeName: "Français",
    spacyModel: "fr_core_news_sm",
    enabled: false,
    variantRules: [],
  },
  {
    _id: "it-IT",
    name: "Italian",
    nativeName: "Italiano",
    spacyModel: "it_core_news_sm",
    enabled: false,
    variantRules: [],
  },
  {
    _id: "pt-PT",
    name: "Portuguese",
    nativeName: "Português",
    spacyModel: "pt_core_news_sm",
    enabled: true,
    variantRules: [],
  },
  {
    _id: "de-DE",
    name: "German",
    nativeName: "Deutsch",
    spacyModel: "de_core_news_sm",
    enabled: true,
    variantRules: [],
  },
];

export type SeedLanguagesSummary = { readonly upserted: number };

/** Upserts the language seeds. Idempotent: repeated runs leave the same documents. */
export const seedLanguages = async (
  db: Db,
  seeds: readonly LanguageSeed[] = languageSeeds,
): Promise<SeedLanguagesSummary> => {
  const languages = db.collection<{ _id: string }>(languagesCollection);
  const now = new Date();
  for (const seed of seeds) {
    const { _id, ...fields } = languageDocumentSchema.parse({
      ...seed,
      createdAt: now,
      updatedAt: now,
    });
    const { createdAt, ...changes } = fields;
    await languages.updateOne(
      { _id },
      { $set: changes, $setOnInsert: { createdAt } },
      { upsert: true },
    );
  }
  return { upserted: seeds.length };
};
