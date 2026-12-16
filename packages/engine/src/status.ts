import { retrievability, type EngineCard } from "./fsrs.ts";

/** A learner item's retrievability at or above this makes its lemma known. */
export const knownRetrievability = 0.85;

/** Parts of speech that are never studied and are excluded from ratios. */
export const ignoredPos = [
  "PROPN",
  "NUM",
  "PUNCT",
  "SYM",
  "X",
  "SPACE",
] as const;

export type LemmaStatus = "known" | "learning" | "unknown";

export type TokenStatus = LemmaStatus | "ignored";

/** The part of a learner item the status rules read. */
export interface StatusItem {
  readonly fsrs: EngineCard;
}

const ignored: ReadonlySet<string> = new Set(ignoredPos);

export const isIgnoredPos = (pos: string): boolean => ignored.has(pos);

/**
 * A lemma's status for one learner. With an item, its retrievability decides
 * between `known` and `learning`. Without one, lemmas at or below the
 * learner's baseline rank count as `known`; others, including lemmas missing
 * from the lexicon (`rank` undefined), are `unknown`.
 */
export const lemmaStatus = (
  item: StatusItem | undefined,
  rank: number | undefined,
  baselineRank: number,
  now: Date,
): LemmaStatus => {
  if (item !== undefined) {
    return retrievability(item.fsrs, now) >= knownRetrievability
      ? "known"
      : "learning";
  }
  if (rank !== undefined && rank <= baselineRank) {
    return "known";
  }
  return "unknown";
};

/** A token's status: `ignored` for excluded parts of speech, else its lemma's. */
export const tokenStatus = (
  pos: string,
  item: StatusItem | undefined,
  rank: number | undefined,
  baselineRank: number,
  now: Date,
): TokenStatus =>
  isIgnoredPos(pos) ? "ignored" : lemmaStatus(item, rank, baselineRank, now);

/** Known tokens over non-ignored tokens; 0 when no token counts. */
export const knownRatio = (statuses: Iterable<TokenStatus>): number => {
  let counted = 0;
  let known = 0;
  for (const status of statuses) {
    if (status === "ignored") {
      continue;
    }
    counted += 1;
    if (status === "known") {
      known += 1;
    }
  }
  return counted === 0 ? 0 : known / counted;
};
