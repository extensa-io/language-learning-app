import { ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { importLexicon } from "../lexicon.ts";
import { lexemesCollection } from "../schemas/lexemes.ts";
import { createLexemesRepository } from "./lexemes.ts";
import { createTestDb } from "./phase2-test-support.ts";

const ctx = createTestDb("db_lexemes");
const lexemes = createLexemesRepository(ctx.db);

beforeAll(async () => {
  await ctx.setUp();
  await importLexicon(ctx.db, {
    language: "es-ES",
    entries: [
      { lemma: "de", pos: "ADP", rank: 1, cefrBand: "A1" },
      { lemma: "tener", pos: "VERB", rank: 2, cefrBand: "A1" },
      { lemma: "casa", pos: "NOUN", rank: 3, cefrBand: "A1" },
      { lemma: "reunión", pos: "NOUN", rank: 4, cefrBand: "A2" },
    ],
  });
  await importLexicon(ctx.db, {
    language: "fr-FR",
    entries: [{ lemma: "maison", pos: "NOUN", rank: 1, cefrBand: "A1" }],
  });
});
afterAll(ctx.tearDown);

const idOf = async (lemma: string): Promise<ObjectId> => {
  const [doc] = await lexemes.findByKeys("es-ES", [
    {
      lemma,
      pos: lemma === "tener" ? "VERB" : lemma === "de" ? "ADP" : "NOUN",
    },
  ]);
  if (doc === undefined) throw new Error(`missing ${lemma}`);
  return doc._id;
};

describe("lexemes repository", () => {
  it("finds by (lemma, pos) keys and skips keys outside the lexicon", async () => {
    const found = await lexemes.findByKeys("es-ES", [
      { lemma: "casa", pos: "NOUN" },
      { lemma: "casa", pos: "VERB" },
      { lemma: "Madrid", pos: "PROPN" },
    ]);
    expect(found.map((l) => l.lemma)).toStrictEqual(["casa"]);
  });

  it("scopes ids to the language", async () => {
    const casa = await idOf("casa");
    expect((await lexemes.findById("es-ES", casa))?.lemma).toBe("casa");
    expect(await lexemes.findById("fr-FR", casa)).toBeNull();
    expect(await lexemes.findByIds("fr-FR", [casa])).toStrictEqual([]);
  });

  it("returns the next new lexemes above a rank, skipping excluded ids", async () => {
    const casa = await idOf("casa");
    const next = await lexemes.nextNew("es-ES", 1, [casa], 10);
    expect(next.map((l) => l.lemma)).toStrictEqual(["tener", "reunión"]);
    expect(await lexemes.nextNew("es-ES", 0, [], 0)).toStrictEqual([]);
  });

  it("stores an English gloss without user data", async () => {
    const tener = await idOf("tener");
    const generatedAt = new Date("2026-12-15T09:00:00.000Z");
    await lexemes.setEnglishGloss(tener, {
      text: "to have",
      model: "gpt-6-luna",
      generatedAt,
    });
    expect((await lexemes.findById("es-ES", tener))?.glosses).toStrictEqual({
      en: { text: "to have", model: "gpt-6-luna", generatedAt },
    });
    const raw = await ctx.db
      .collection(lexemesCollection)
      .findOne({ _id: tener });
    expect(Object.keys(raw ?? {})).not.toContain("userId");
  });
});
