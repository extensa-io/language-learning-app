/** Query keys for the library and the reader. Scoped by language, and cleared with the session. */
export const libraryKeys = {
  list: (language: string) => ["library", language, "articles"] as const,
  article: (language: string, id: string) =>
    ["library", language, "article", id] as const,
  word: (language: string, lexemeId: string) =>
    ["library", language, "word", lexemeId] as const,
};
