import { describe, expect, it } from "vitest";
import {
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
      "2",
    ]);
    expect(analysis.lemmaCounts).toStrictEqual([
      { lemma: "casa", pos: "NOUN", count: 2 },
    ]);
    expect(analysis.wordCount).toBe(2);
    expect(JSON.stringify(analysis)).not.toContain("userId");
  });
});
