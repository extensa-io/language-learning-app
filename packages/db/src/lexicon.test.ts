import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { importLexicon, parseLexiconFile } from "./lexicon.ts";
import { createTestDb } from "./repositories/phase2-test-support.ts";
import { lexemesCollection } from "./schemas/lexemes.ts";

const ctx = createTestDb("db_lexicon");

beforeAll(ctx.setUp);
afterAll(ctx.tearDown);

const valid = {
  language: "es-ES",
  entries: [
    { lemma: "de", pos: "ADP", rank: 1, cefrBand: "A1" },
    { lemma: "tener", pos: "VERB", rank: 2, cefrBand: "A1" },
    { lemma: "reunión", pos: "NOUN", rank: 1500, cefrBand: "A2" },
  ],
};

describe("parseLexiconFile", () => {
  it("accepts a valid file for the requested language", () => {
    expect(parseLexiconFile(valid, "es-ES").ok).toBe(true);
  });

  it.each([
    ["not an object", "[]"],
    ["no entries", { language: "es-ES", entries: [] }],
    [
      "bad pos",
      {
        ...valid,
        entries: [{ lemma: "de", pos: "prep", rank: 1, cefrBand: "A1" }],
      },
    ],
    [
      "rank zero",
      {
        ...valid,
        entries: [{ lemma: "de", pos: "ADP", rank: 0, cefrBand: "A1" }],
      },
    ],
    [
      "unknown field",
      {
        ...valid,
        entries: [
          { lemma: "de", pos: "ADP", rank: 1, cefrBand: "A1", userId: "x" },
        ],
      },
    ],
    [
      "duplicate lemma",
      {
        ...valid,
        entries: [
          { lemma: "de", pos: "ADP", rank: 1, cefrBand: "A1" },
          { lemma: "de", pos: "ADP", rank: 2, cefrBand: "A1" },
        ],
      },
    ],
    [
      "duplicate rank",
      {
        ...valid,
        entries: [
          { lemma: "de", pos: "ADP", rank: 1, cefrBand: "A1" },
          { lemma: "a", pos: "ADP", rank: 1, cefrBand: "A1" },
        ],
      },
    ],
  ])("rejects %s", (_name, raw) => {
    expect(parseLexiconFile(raw, "es-ES").ok).toBe(false);
  });

  it("rejects a file for another language", () => {
    expect(parseLexiconFile(valid, "fr-FR")).toStrictEqual({
      ok: false,
      error: "file is for es-ES, not fr-FR",
    });
  });
});

describe("importLexicon", () => {
  it("inserts every entry, then inserts nothing on a second run", async () => {
    const parsed = parseLexiconFile(valid, "es-ES");
    if (!parsed.ok) throw new Error(parsed.error);
    expect(await importLexicon(ctx.db, parsed.value)).toStrictEqual({
      entries: 3,
      inserted: 3,
      updated: 0,
    });
    expect(await importLexicon(ctx.db, parsed.value)).toStrictEqual({
      entries: 3,
      inserted: 0,
      updated: 0,
    });
    expect(await ctx.db.collection(lexemesCollection).countDocuments()).toBe(3);
  });

  it("updates rank and band but keeps a cached gloss", async () => {
    const lexemes = ctx.db.collection(lexemesCollection);
    await importLexicon(ctx.db, {
      language: "es-ES",
      entries: [{ lemma: "tener", pos: "VERB", rank: 2, cefrBand: "A1" }],
    });
    await lexemes.updateOne(
      { language: "es-ES", lemma: "tener", pos: "VERB" },
      {
        $set: {
          "glosses.en": {
            text: "to have",
            model: "gpt-6-luna",
            generatedAt: new Date(),
          },
        },
      },
    );
    const summary = await importLexicon(ctx.db, {
      language: "es-ES",
      entries: [{ lemma: "tener", pos: "VERB", rank: 3, cefrBand: "A1" }],
    });
    expect(summary).toStrictEqual({ entries: 1, inserted: 0, updated: 1 });
    const tener = await lexemes.findOne({ lemma: "tener" });
    expect(tener).toMatchObject({
      rank: 3,
      glosses: { en: { text: "to have" } },
    });
  });

  it("writes nothing for a malformed file", async () => {
    const before = await ctx.db.collection(lexemesCollection).countDocuments();
    const parsed = parseLexiconFile(
      {
        language: "es-ES",
        entries: [
          { lemma: "nuevo", pos: "ADJ", rank: 9000, cefrBand: "C1" },
          { lemma: "roto", pos: "ADJ", rank: "x", cefrBand: "C1" },
        ],
      },
      "es-ES",
    );
    expect(parsed.ok).toBe(false);
    expect(await ctx.db.collection(lexemesCollection).countDocuments()).toBe(
      before,
    );
  });
});
