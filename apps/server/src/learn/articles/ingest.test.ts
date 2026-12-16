import { describe, expect, it } from "vitest";
import {
  analysisMatchesText,
  contentHash,
  deriveTitle,
  derivedTitleMaxLength,
  normalizeText,
  toAnalysis,
} from "./ingest.ts";

describe("normalizeText", () => {
  it("applies NFC, collapses spaces and keeps paragraphs", () => {
    const decomposed = "reunión";
    expect(
      normalizeText(
        `  Ayer\t tuvimos una ${decomposed}.\r\n\r\n\r\n\nFue  larga.  \n`,
      ),
    ).toBe("Ayer tuvimos una reunión.\n\nFue larga.");
  });

  it("turns non-breaking spaces into spaces", () => {
    expect(normalizeText("una casa")).toBe("una casa");
  });
});

describe("contentHash", () => {
  it("depends on the language and the normalized text", () => {
    const a = contentHash("es-ES", "Hola");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(contentHash("es-ES", "Hola")).toBe(a);
    expect(contentHash("pt-PT", "Hola")).not.toBe(a);
    expect(contentHash("es-ES", "Hola.")).not.toBe(a);
  });
});

describe("deriveTitle", () => {
  it("uses a short first line as is", () => {
    expect(deriveTitle("Una casa\nTexto")).toBe("Una casa");
  });

  it("cuts a long first line on a word boundary", () => {
    const title = deriveTitle(
      "Ayer tuvimos una reunión muy larga en la oficina central de Madrid con todo el equipo.",
    );
    expect(title.length).toBeLessThanOrEqual(derivedTitleMaxLength + 1);
    expect(title).toBe(
      "Ayer tuvimos una reunión muy larga en la oficina central de…",
    );
  });
});

describe("toAnalysis", () => {
  it("drops whitespace tokens and counts alphabetic lemmas", () => {
    const analysis = toAnalysis(
      "a".repeat(64),
      "es-ES",
      {
        tokens: [
          {
            text: "Casa",
            lemma: "casa",
            pos: "NOUN",
            start: 0,
            end: 4,
            isAlpha: true,
            isPunct: false,
          },
          {
            text: "\n",
            lemma: "\n",
            pos: "SPACE",
            start: 4,
            end: 5,
            isAlpha: false,
            isPunct: false,
          },
          {
            text: "casas",
            lemma: "casa",
            pos: "NOUN",
            start: 5,
            end: 10,
            isAlpha: true,
            isPunct: false,
          },
          {
            text: "2",
            lemma: "2",
            pos: "NUM",
            start: 11,
            end: 12,
            isAlpha: false,
            isPunct: false,
          },
        ],
        sentences: [{ start: 0, end: 12 }],
      },
      new Date("2026-12-16T00:00:00.000Z"),
    );
    expect(analysis.tokens.map((t) => t.lemma)).toStrictEqual([
      "casa",
      "casa",
      "NUM",
    ]);
    expect(analysis.lemmaCounts).toStrictEqual([
      { lemma: "casa", pos: "NOUN", count: 2 },
    ]);
    expect(analysis.wordCount).toBe(2);
    expect(JSON.stringify(analysis)).not.toContain("userId");
  });
});

describe("toAnalysis redaction", () => {
  it("keeps no names or numbers from the text in the shared analysis", () => {
    const analysis = toAnalysis(
      "b".repeat(64),
      "es-ES",
      {
        tokens: [
          {
            text: "Lucía",
            lemma: "Lucía",
            pos: "PROPN",
            start: 0,
            end: 5,
            isAlpha: true,
            isPunct: false,
          },
          {
            text: "llama",
            lemma: "llamar",
            pos: "VERB",
            start: 6,
            end: 11,
            isAlpha: true,
            isPunct: false,
          },
          {
            text: "600123456",
            lemma: "600123456",
            pos: "NUM",
            start: 12,
            end: 21,
            isAlpha: false,
            isPunct: false,
          },
        ],
        sentences: [{ start: 0, end: 21 }],
      },
      new Date(),
    );
    const stored = JSON.stringify(analysis);
    expect(stored).not.toContain("Lucía");
    expect(stored).not.toContain("600123456");
    expect(analysis.tokens.map((t) => t.lemma)).toStrictEqual([
      "PROPN",
      "llamar",
      "NUM",
    ]);
    expect(analysis.lemmaCounts).toStrictEqual([
      { lemma: "llamar", pos: "VERB", count: 1 },
    ]);
    expect(analysis.wordCount).toBe(2);
  });
});

describe("analysisMatchesText", () => {
  const token = {
    text: "casa",
    lemma: "casa",
    pos: "NOUN" as const,
    start: 4,
    end: 8,
    isAlpha: true,
    isPunct: false,
  };
  const text = "Una casa.";

  it("accepts spans that slice the text", () => {
    expect(
      analysisMatchesText(
        { tokens: [token], sentences: [{ start: 0, end: 9 }] },
        text,
      ),
    ).toBe(true);
  });

  it.each([
    [
      "a token past the end",
      { tokens: [{ ...token, end: 999_999 }], sentences: [] },
    ],
    [
      "a token that slices other text",
      { tokens: [{ ...token, start: 0, end: 4 }], sentences: [] },
    ],
    [
      "a sentence past the end",
      { tokens: [token], sentences: [{ start: 0, end: 10 }] },
    ],
  ])("rejects %s", (_name, response) => {
    expect(analysisMatchesText(response, text)).toBe(false);
  });
});
