import { createHash } from "node:crypto";
import {
  articleTextMaxLength,
  type LemmatizeResponse,
} from "@parlot/contracts";
import { isIgnoredPos } from "@parlot/engine";
import type {
  ArticleAnalysesRepository,
  ArticleAnalysisDocument,
  ArticleDocument,
  ArticlesRepository,
  PosValue,
} from "@parlot/db";
import type {
  LemmatizerClient,
  LemmatizerError,
} from "../../lib/lemmatizer.ts";

/** Longest derived title, cut on a word boundary. */
export const derivedTitleMaxLength = 60;

/**
 * Normalizes pasted text: Unicode NFC, `\n` line endings, runs of spaces and tabs
 * collapsed to one space, at most one blank line between paragraphs, trimmed.
 */
export const normalizeText = (text: string): string =>
  text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** sha256 of the language code, a newline and the normalized text. */
export const contentHash = (language: string, normalized: string): string =>
  createHash("sha256").update(`${language}\n${normalized}`).digest("hex");

/** The first words of the text, at most 60 characters, for an untitled article. */
export const deriveTitle = (normalized: string): string => {
  const firstLine = normalized.split("\n", 1)[0] ?? normalized;
  if (firstLine.length <= derivedTitleMaxLength) return firstLine;
  const cut = firstLine.slice(0, derivedTitleMaxLength + 1);
  const lastSpace = cut.lastIndexOf(" ");
  const words =
    lastSpace > 0
      ? cut.slice(0, lastSpace)
      : cut.slice(0, derivedTitleMaxLength);
  return `${words.replace(/[\s,;:.-]+$/, "")}…`;
};

const lemmaMaxLength = 100;

/**
 * Whether every token and sentence span lies inside `text` and every token's
 * offsets slice exactly its text. Analyses that fail are never cached.
 */
export const analysisMatchesText = (
  response: LemmatizeResponse,
  text: string,
): boolean =>
  response.tokens.every(
    (token) =>
      token.end <= text.length &&
      text.slice(token.start, token.end) === token.text,
  ) && response.sentences.every((sentence) => sentence.end <= text.length);

/**
 * The shared analysis of one text: lemmatizer tokens without whitespace. Tokens
 * of ignored parts of speech (names, numbers, symbols, punctuation) keep only
 * their tag as lemma, so the shared store holds no names or numbers from the text.
 */
export const toAnalysis = (
  hash: string,
  language: string,
  response: LemmatizeResponse,
  now: Date,
): ArticleAnalysisDocument => {
  const tokens = response.tokens
    .filter((token) => token.pos !== "SPACE")
    .map(({ start, end, lemma, pos, isAlpha }) => ({
      start,
      end,
      lemma: isIgnoredPos(pos) ? pos : lemma,
      pos,
      isAlpha,
    }));
  const counts = new Map<
    string,
    { lemma: string; pos: PosValue; count: number }
  >();
  let wordCount = 0;
  for (const token of tokens) {
    if (!token.isAlpha) continue;
    wordCount += 1;
    if (isIgnoredPos(token.pos) || token.lemma.length > lemmaMaxLength)
      continue;
    const key = `${token.lemma}\u0000${token.pos}`;
    const entry = counts.get(key);
    if (entry === undefined)
      counts.set(key, { lemma: token.lemma, pos: token.pos, count: 1 });
    else entry.count += 1;
  }
  return {
    _id: hash,
    language,
    tokens,
    sentences: response.sentences.map(({ start, end }) => ({ start, end })),
    lemmaCounts: [...counts.values()],
    wordCount,
    createdAt: now,
  };
};

export type IngestDeps = {
  readonly articles: ArticlesRepository;
  readonly articleAnalyses: ArticleAnalysesRepository;
  readonly lemmatizer: LemmatizerClient;
  readonly now?: () => Date;
};

export type IngestInput = {
  readonly language: string;
  readonly title?: string;
  readonly text: string;
};

export type IngestResult =
  | {
      readonly ok: true;
      readonly value: {
        readonly created: boolean;
        readonly article: ArticleDocument;
        readonly analysis: ArticleAnalysisDocument;
      };
    }
  | {
      readonly ok: false;
      readonly error: LemmatizerError | { readonly code: "text_too_long" };
    };

/**
 * Stores pasted text for its owner. The same normalized text from the same owner
 * returns the existing article; the analysis is shared across owners by content
 * hash and computed only when no owner has analyzed that text yet.
 */
export const ingestText = async (
  deps: IngestDeps,
  userId: ArticleDocument["userId"],
  input: IngestInput,
): Promise<IngestResult> => {
  const now = (deps.now ?? (() => new Date()))();
  const text = normalizeText(input.text);
  // Normalization can lengthen text (NFC expands some characters); recheck.
  if (text.length > articleTextMaxLength)
    return { ok: false, error: { code: "text_too_long" } };
  const hash = contentHash(input.language, text);

  const loadAnalysis = async (): Promise<
    | { ok: true; value: ArticleAnalysisDocument }
    | { ok: false; error: LemmatizerError }
  > => {
    const cached = await deps.articleAnalyses.findById(hash);
    if (cached !== null) return { ok: true, value: cached };
    const result = await deps.lemmatizer.lemmatize(input.language, text);
    if (!result.ok) return result;
    if (!analysisMatchesText(result.value, text))
      return {
        ok: false,
        error: { code: "lemmatizer_unavailable", reason: "invalid_response" },
      };
    return {
      ok: true,
      value: await deps.articleAnalyses.saveIfAbsent(
        toAnalysis(hash, input.language, result.value, now),
      ),
    };
  };

  const existing = await deps.articles.findByHash(userId, hash);
  const analysis = await loadAnalysis();
  if (!analysis.ok) return analysis;
  if (existing !== null)
    return {
      ok: true,
      value: { created: false, article: existing, analysis: analysis.value },
    };

  const created = await deps.articles.create(userId, {
    language: input.language,
    source: "text",
    url: null,
    title: input.title ?? deriveTitle(text),
    text,
    contentHash: hash,
  });
  return {
    ok: true,
    value: created.ok
      ? { created: true, article: created.value, analysis: analysis.value }
      : { created: false, article: created.existing, analysis: analysis.value },
  };
};
