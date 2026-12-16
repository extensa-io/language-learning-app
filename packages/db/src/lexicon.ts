import { ObjectId, type AnyBulkWriteOperation, type Db } from "mongodb";
import { z } from "zod";
import {
  cefrBandSchema,
  lemmaValueSchema,
  lexemesCollection,
} from "./schemas/lexemes.ts";
import { languageCodeValueSchema, posValueSchema } from "./schemas/values.ts";

/**
 * A lexicon file, `data/lexicon/<language>.json`, as written by `pnpm lexicon:build`:
 * lemmas by frequency rank with their CEFR band.
 */
export const lexiconFileSchema = z
  .object({
    language: languageCodeValueSchema,
    entries: z
      .array(
        z.strictObject({
          lemma: lemmaValueSchema,
          pos: posValueSchema,
          rank: z.number().int().min(1),
          cefrBand: cefrBandSchema,
        }),
      )
      .min(1),
  })
  .superRefine((file, context) => {
    const keys = new Set<string>();
    const ranks = new Set<number>();
    for (const [index, entry] of file.entries.entries()) {
      const key = `${entry.lemma}\u0000${entry.pos}`;
      if (keys.has(key) || ranks.has(entry.rank))
        context.addIssue({
          code: "custom",
          message: "Each (lemma, pos) and each rank must appear once.",
          path: ["entries", index],
        });
      keys.add(key);
      ranks.add(entry.rank);
    }
  });

export type LexiconFile = z.infer<typeof lexiconFileSchema>;

export type ParseLexiconResult =
  | { readonly ok: true; readonly value: LexiconFile }
  | { readonly ok: false; readonly error: string };

/** Validates a whole lexicon file before anything is written. */
export const parseLexiconFile = (
  raw: unknown,
  language: string,
): ParseLexiconResult => {
  const parsed = lexiconFileSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue === undefined ? "" : ` at ${issue.path.join(".")}`;
    return { ok: false, error: `invalid lexicon file${where}` };
  }
  if (parsed.data.language !== language)
    return {
      ok: false,
      error: `file is for ${parsed.data.language}, not ${language}`,
    };
  return { ok: true, value: parsed.data };
};

export type ImportLexiconSummary = {
  readonly entries: number;
  readonly inserted: number;
  readonly updated: number;
};

const batchSize = 1_000;

/**
 * Upserts lexemes by `(language, lemma, pos)`, updating rank and band and keeping
 * cached glosses. Idempotent: a second run inserts nothing.
 */
export const importLexicon = async (
  db: Db,
  file: LexiconFile,
): Promise<ImportLexiconSummary> => {
  const lexemes = db.collection(lexemesCollection);
  const now = new Date();
  let inserted = 0;
  let updated = 0;
  for (let start = 0; start < file.entries.length; start += batchSize) {
    const operations: AnyBulkWriteOperation[] = file.entries
      .slice(start, start + batchSize)
      .map((entry) => ({
        updateOne: {
          filter: {
            language: file.language,
            lemma: entry.lemma,
            pos: entry.pos,
          },
          update: {
            $set: { rank: entry.rank, cefrBand: entry.cefrBand },
            $setOnInsert: {
              _id: new ObjectId(),
              glosses: {},
              createdAt: now,
              updatedAt: now,
            },
          },
          upsert: true,
        },
      }));
    const result = await lexemes.bulkWrite(operations, { ordered: false });
    inserted += result.upsertedCount;
    updated += result.modifiedCount;
  }
  return { entries: file.entries.length, inserted, updated };
};
