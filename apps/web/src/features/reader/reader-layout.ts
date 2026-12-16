import type { ArticleToken } from "@parlot/contracts";

export type PlacedToken = {
  readonly index: number;
  readonly token: ArticleToken;
};

export type ParagraphLayout = {
  readonly start: number;
  readonly text: string;
  /** Only tokens whose offsets fit this paragraph and its text, in order. */
  readonly tokens: readonly PlacedToken[];
};

/**
 * Splits the text into paragraphs on line breaks and places each token in its paragraph.
 * A token whose offsets are not whole numbers, run backwards, overlap the one before, or
 * cross the paragraph is left out, so that stretch of text renders as plain text.
 */
export function layoutParagraphs(
  text: string,
  tokens: readonly ArticleToken[],
): ParagraphLayout[] {
  const paragraphs: { start: number; end: number }[] = [];
  let start = 0;
  for (const line of text.split("\n")) {
    if (line.trim() !== "")
      paragraphs.push({ start, end: start + line.length });
    start += line.length + 1;
  }

  const layouts: ParagraphLayout[] = paragraphs.map((p) => ({
    start: p.start,
    text: text.slice(p.start, p.end),
    tokens: [],
  }));
  const placed: PlacedToken[][] = layouts.map(() => []);

  let paragraph = 0;
  let cursor = 0;
  tokens.forEach((token, index) => {
    if (
      !Number.isInteger(token.start) ||
      !Number.isInteger(token.end) ||
      token.end <= token.start ||
      token.start < cursor
    )
      return;
    // Look ahead without moving the pointer: a bad token must not skip the words after it.
    let candidate = paragraph;
    while ((paragraphs[candidate]?.end ?? Infinity) <= token.start)
      candidate += 1;
    const current = paragraphs[candidate];
    const bucket = placed[candidate];
    if (
      current === undefined ||
      bucket === undefined ||
      token.start < current.start ||
      token.end > current.end
    )
      return;
    paragraph = candidate;
    bucket.push({ index, token });
    cursor = token.end;
  });

  return layouts.map((layout, i) => ({ ...layout, tokens: placed[i] ?? [] }));
}
