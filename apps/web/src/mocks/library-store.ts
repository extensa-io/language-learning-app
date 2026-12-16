import {
  articleTextMaxLength,
  type ArticleCreate,
  type ArticleDetail,
  type ArticleListItem,
  type ArticleToken,
  type LearnItem,
  type TokenStatus,
  type WordLookup,
} from "@parlot/contracts";
import {
  articleDetail,
  lexemeIdCasa,
  lexemeIdCorrer,
  lexemeIdTener,
} from "@parlot/contracts/fixtures";
import type { MockUserKey } from "./fixtures/auth";
import { adoptMockItem, mockItemStatus } from "./learn-store";

/** An article as the mock keeps it: the detail with base statuses, plus list-only fields. */
export type MockArticle = {
  detail: ArticleDetail;
  source: ArticleListItem["source"];
  createdAt: string;
};

type MockLexeme = {
  lemma: string;
  pos: ArticleToken["pos"];
  gloss: string | null;
};

type MockLibrary = {
  articles: MockArticle[];
  lexemes: Map<string, MockLexeme>;
  /** Lexeme ids sent to the items endpoint, in order, for tests to inspect. */
  itemRequests: string[];
  nextArticle: number;
};

const states = new Map<MockUserKey, MockLibrary>();

const glosses: Readonly<Record<string, string | null>> = {
  [lexemeIdTener]: "to have",
  [lexemeIdCasa]: "house",
  [lexemeIdCorrer]: null,
};

function registerLexemes(
  state: MockLibrary,
  tokens: readonly ArticleToken[],
): void {
  for (const token of tokens) {
    if (token.lexemeId === null || state.lexemes.has(token.lexemeId)) continue;
    state.lexemes.set(token.lexemeId, {
      lemma: token.lemma,
      pos: token.pos,
      gloss: glosses[token.lexemeId] ?? null,
    });
  }
}

function seeded(): MockLibrary {
  const state: MockLibrary = {
    articles: [
      {
        detail: structuredClone(articleDetail),
        source: "text",
        createdAt: "2026-12-15T10:00:00.000Z",
      },
    ],
    lexemes: new Map(),
    itemRequests: [],
    nextArticle: 1,
  };
  registerLexemes(state, articleDetail.tokens);
  return state;
}

function stateFor(user: MockUserKey): MockLibrary {
  const existing = states.get(user);
  if (existing) return existing;
  const created = seeded();
  states.set(user, created);
  return created;
}

/**
 * The token with the learner's review state applied: a word rated Easy is known, a word
 * with an item that the article had as unknown is learning. Words the article already
 * had as known, learning or ignored keep that status.
 */
function withReviewState(user: MockUserKey, token: ArticleToken): ArticleToken {
  if (token.lexemeId === null) return token;
  const reviewed = mockItemStatus(user, token.lexemeId);
  if (reviewed === undefined || token.status === "ignored") return token;
  if (reviewed === "known") return { ...token, status: "known" };
  return token.status === "unknown" ? { ...token, status: "learning" } : token;
}

/** Known over non-ignored tokens, as the contract defines it. */
function knownRatio(tokens: readonly ArticleToken[]): number {
  const counted = tokens.filter((token) => token.status !== "ignored");
  if (counted.length === 0) return 0;
  return (
    counted.filter((token) => token.status === "known").length / counted.length
  );
}

function detailOf(user: MockUserKey, article: MockArticle): ArticleDetail {
  const tokens = article.detail.tokens.map((token) =>
    withReviewState(user, token),
  );
  return { ...article.detail, tokens, knownRatio: knownRatio(tokens) };
}

function listItemOf(user: MockUserKey, article: MockArticle): ArticleListItem {
  const detail = detailOf(user, article);
  return {
    id: detail.id,
    title: detail.title,
    source: article.source,
    knownRatio: detail.knownRatio,
    newLemmaCount: new Set(
      detail.tokens
        .filter((token) => token.status === "unknown")
        .map((token) => token.lemma),
    ).size,
    wordCount: detail.tokens.length,
    createdAt: article.createdAt,
  };
}

export function listMockArticles(user: MockUserKey): ArticleListItem[] {
  const state = stateFor(user);
  return state.articles
    .map((article) => listItemOf(user, article))
    .sort(
      (a, b) =>
        b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
    );
}

export function getMockArticle(
  user: MockUserKey,
  id: string,
): ArticleDetail | undefined {
  const state = stateFor(user);
  const article = state.articles.find((entry) => entry.detail.id === id);
  return article === undefined ? undefined : detailOf(user, article);
}

export function deleteMockArticle(user: MockUserKey, id: string): boolean {
  const state = stateFor(user);
  const index = state.articles.findIndex((entry) => entry.detail.id === id);
  if (index < 0) return false;
  state.articles.splice(index, 1);
  return true;
}

export function getMockWord(
  user: MockUserKey,
  lexemeId: string,
): WordLookup | undefined {
  const state = stateFor(user);
  const lexeme = state.lexemes.get(lexemeId);
  if (lexeme === undefined) return undefined;
  const base = state.articles
    .flatMap((article) => article.detail.tokens)
    .find((token) => token.lexemeId === lexemeId);
  const status: TokenStatus = base
    ? withReviewState(user, { ...base, lexemeId }).status
    : (mockItemStatus(user, lexemeId) ?? "unknown");
  return {
    lexemeId,
    lemma: lexeme.lemma,
    pos: lexeme.pos,
    gloss: lexeme.gloss,
    status,
  };
}

/**
 * Adds the word to the learner's reviews. Idempotent per lexeme, as the contract says.
 * The item lives in the learning store, so progress and the review queue see it.
 */
export function addMockItem(
  user: MockUserKey,
  lexemeId: string,
): { item: LearnItem; created: boolean } | undefined {
  const state = stateFor(user);
  state.itemRequests.push(lexemeId);
  const lexeme = state.lexemes.get(lexemeId);
  if (lexeme === undefined) return undefined;
  const { itemId, created } = adoptMockItem(user, {
    lexemeId,
    lemma: lexeme.lemma,
    pos: lexeme.pos,
    gloss: lexeme.gloss,
  });
  const item: LearnItem = {
    itemId,
    lexemeId,
    status: mockItemStatus(user, lexemeId) ?? "learning",
  };
  return { item, created };
}

export function mockItemRequests(user: MockUserKey): readonly string[] {
  return stateFor(user).itemRequests;
}

const knownWords = new Set([
  "el",
  "la",
  "los",
  "las",
  "un",
  "una",
  "de",
  "y",
  "en",
  "a",
  "que",
  "es",
  "por",
  "con",
]);

/** A 24-character hex id that is the same for the same lemma. */
function lexemeIdFor(lemma: string): string {
  let hash = 0;
  for (const char of lemma)
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return `665f1c2ab3d4e5f6${hash.toString(16).padStart(8, "0")}`;
}

function normalized(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/** The most the contract allows in a lemma; longer runs of letters stay plain text. */
const articleLemmaMaxLength = 100;

function tokenize(text: string): ArticleToken[] {
  return [...text.matchAll(/\p{L}+/gu)]
    .filter((match) => match[0].length <= articleLemmaMaxLength)
    .map((match): ArticleToken => {
      const lemma = match[0].toLowerCase();
      return {
        start: match.index,
        end: match.index + match[0].length,
        lemma,
        pos: "NOUN",
        lexemeId: lexemeIdFor(lemma),
        status: knownWords.has(lemma) ? "known" : "unknown",
      };
    });
}

/**
 * Stores pasted text as an article. Identical text pasted again returns the existing
 * article, as the contract says. A missing title is the first words of the text.
 */
export function createMockArticle(
  user: MockUserKey,
  body: ArticleCreate,
  now: Date,
): { item: ArticleListItem; created: boolean } {
  const state = stateFor(user);
  const key = normalized(body.text);
  const existing = state.articles.find(
    (entry) => normalized(entry.detail.text) === key,
  );
  if (existing !== undefined)
    return { item: listItemOf(user, existing), created: false };
  const text = body.text.trim().slice(0, articleTextMaxLength);
  const tokens = tokenize(text);
  const article: MockArticle = {
    detail: {
      id: `665f1c2ab3d4e5f6a7b9${String(1000 + state.nextArticle++).padStart(4, "0")}`,
      title:
        body.title ?? text.split(/\s+/).slice(0, 5).join(" ").slice(0, 200),
      text,
      tokens,
      knownRatio: 0,
    },
    source: "text",
    createdAt: now.toISOString(),
  };
  registerLexemes(state, tokens);
  state.articles.push(article);
  return { item: listItemOf(user, article), created: true };
}

/** Test setup: replaces the learner's articles with these. */
export function setMockArticles(
  user: MockUserKey,
  articles: readonly MockArticle[],
): void {
  const state = stateFor(user);
  state.articles = articles.map((article) => ({ ...article }));
  for (const article of articles) registerLexemes(state, article.detail.tokens);
}

/** Test setup: gives the lexeme a gloss, or removes it with `null`. */
export function setMockGloss(
  user: MockUserKey,
  lexemeId: string,
  gloss: string | null,
): void {
  const lexeme = stateFor(user).lexemes.get(lexemeId);
  if (lexeme !== undefined) lexeme.gloss = gloss;
}

/** In-memory only: a page reload or a test reset starts over. */
export function resetMockLibrary(): void {
  states.clear();
}
