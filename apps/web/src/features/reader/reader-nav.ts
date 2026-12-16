import type { ArticleToken } from "@parlot/contracts";

/**
 * The words the arrow keys visit, among those that are actually drawn. Unknown words are
 * the targets; once none are left, every word that opens a popover is, so learning and
 * known words stay reachable without a pointer.
 */
export function navigableWords(
  tokens: readonly ArticleToken[],
  rendered: readonly number[],
): number[] {
  const unknown = rendered.filter((i) => tokens[i]?.status === "unknown");
  if (unknown.length > 0) return unknown;
  return rendered.filter((i) => {
    const status = tokens[i]?.status;
    return status === "learning" || status === "known";
  });
}

/** The word after (or before) `from` in `words`, or `null` at the end. */
export function stepWord(
  words: readonly number[],
  from: number,
  direction: 1 | -1,
): number | null {
  return direction === 1
    ? (words.find((i) => i > from) ?? null)
    : (words.findLast((i) => i < from) ?? null);
}

/** The reader's one tab stop: the last focused word if still a target, else the next one, else the first. */
export function tabStopWord(
  words: readonly number[],
  from: number,
): number | null {
  if (words.includes(from)) return from;
  return stepWord(words, from, 1) ?? words[0] ?? null;
}
