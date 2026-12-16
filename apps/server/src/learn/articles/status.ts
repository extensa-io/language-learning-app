import type { ObjectId } from "mongodb";
import type { ArticleToken } from "@parlot/contracts";
import {
  isIgnoredPos,
  knownRatio,
  lemmaStatus,
  tokenStatus,
  type EngineCard,
  type LemmaStatus,
  type TokenStatus,
} from "@parlot/engine";
import type {
  ArticleAnalysisDocument,
  EnrollmentDocument,
  FsrsCard,
  LearnerItemDocument,
  LearnerItemsRepository,
  LexemeDocument,
  LexemesRepository,
} from "@parlot/db";

/** Contract limit on a token's lemma; longer lemmas are left out of the response. */
const lemmaMaxLength = 100;

/** Lexeme lookups per query; keeps `$or` filters small for long article lists. */
const lookupChunk = 500;

export type ScoredArticle = {
  readonly tokens: ArticleToken[];
  readonly knownRatio: number;
  readonly newLemmaCount: number;
  readonly wordCount: number;
};

const keyOf = (lemma: string, pos: string): string => `${lemma}\u0000${pos}`;

/** The stored card as the engine reads it (an absent `last_review` stays absent). */
export const engineCard = (fsrs: FsrsCard): EngineCard => {
  const { last_review, ...rest } = fsrs;
  return last_review === undefined ? rest : { ...rest, last_review };
};

/** The learner's status for a lexeme they may have an item for. */
export const statusOf = (
  item: LearnerItemDocument | undefined,
  rank: number | undefined,
  enrollment: EnrollmentDocument,
  now: Date,
): LemmaStatus =>
  lemmaStatus(
    item === undefined ? undefined : { fsrs: engineCard(item.fsrs) },
    rank,
    enrollment.baselineRank,
    now,
  );

export type ScoreDeps = {
  readonly lexemes: LexemesRepository;
  readonly learnerItems: LearnerItemsRepository;
};

/**
 * Token statuses and counts for each analysis, computed for one learner at `now`.
 * Words and the learner's items are loaded once for all analyses.
 */
export const scoreAnalyses = async (
  deps: ScoreDeps,
  userId: ObjectId,
  enrollment: EnrollmentDocument,
  analyses: readonly ArticleAnalysisDocument[],
  now: Date,
): Promise<Map<string, ScoredArticle>> => {
  const language = enrollment.language;
  const keys = new Map<string, { lemma: string; pos: LexemeDocument["pos"] }>();
  for (const analysis of analyses)
    for (const token of analysis.tokens)
      if (token.isAlpha && !isIgnoredPos(token.pos))
        keys.set(keyOf(token.lemma, token.pos), {
          lemma: token.lemma,
          pos: token.pos,
        });

  const lexemeByKey = new Map<string, LexemeDocument>();
  const all = [...keys.values()];
  for (let start = 0; start < all.length; start += lookupChunk) {
    const found = await deps.lexemes.findByKeys(
      language,
      all.slice(start, start + lookupChunk),
    );
    for (const lexeme of found)
      lexemeByKey.set(keyOf(lexeme.lemma, lexeme.pos), lexeme);
  }

  const items = await deps.learnerItems.findByLexemeIds(
    userId,
    language,
    [...lexemeByKey.values()].map((lexeme) => lexeme._id),
  );
  const itemByLexeme = new Map(
    items.map((item) => [item.itemId.toHexString(), item]),
  );

  const scored = new Map<string, ScoredArticle>();
  for (const analysis of analyses) {
    const tokens: ArticleToken[] = [];
    const statuses: TokenStatus[] = [];
    const unknownLemmas = new Set<string>();
    for (const token of analysis.tokens) {
      if (!token.isAlpha || token.lemma.length > lemmaMaxLength) continue;
      const key = keyOf(token.lemma, token.pos);
      const lexeme = lexemeByKey.get(key);
      const item =
        lexeme === undefined
          ? undefined
          : itemByLexeme.get(lexeme._id.toHexString());
      const status = tokenStatus(
        token.pos,
        item === undefined ? undefined : { fsrs: engineCard(item.fsrs) },
        lexeme?.rank,
        enrollment.baselineRank,
        now,
      );
      statuses.push(status);
      if (status === "unknown") unknownLemmas.add(key);
      tokens.push({
        start: token.start,
        end: token.end,
        lemma: token.lemma,
        pos: token.pos,
        lexemeId: lexeme === undefined ? null : lexeme._id.toHexString(),
        status,
      });
    }
    scored.set(analysis._id, {
      tokens,
      knownRatio: knownRatio(statuses),
      newLemmaCount: unknownLemmas.size,
      // Counted at ingestion, independent of which tokens the response includes.
      wordCount: analysis.wordCount,
    });
  }
  return scored;
};
