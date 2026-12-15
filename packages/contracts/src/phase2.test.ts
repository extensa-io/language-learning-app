import { describe, expect, it } from "vitest";
import {
  articleCreateSchema,
  articleDetailSchema,
  articleListQuerySchema,
  articleParamsSchema,
  articleTokenSchema,
} from "./articles.ts";
import {
  cefrLevelSchema,
  enrollmentCreateSchema,
  enrollmentSchema,
} from "./enrollments.ts";
import {
  languageCodeSchema,
  languageParamsSchema,
  languageSummarySchema,
} from "./languages.ts";
import {
  lemmatizeRequestSchema,
  lemmatizeResponseSchema,
  lemmatizeTokenSchema,
} from "./lemmatizer.ts";
import { posSchema } from "./pos.ts";
import { progressSummarySchema } from "./progress.ts";
import {
  reviewAnswerSchema,
  reviewCardSchema,
  reviewQueueQuerySchema,
  reviewQueueSchema,
  reviewResultSchema,
} from "./reviews.ts";
import {
  learnItemCreateSchema,
  tokenStatusSchema,
  wordLookupSchema,
  wordParamsSchema,
} from "./words.ts";
import {
  articleCreateText,
  articleDetail,
  progressSummary,
  reviewAnswerExisting,
  reviewAnswerNew,
  reviewQueue,
  wordLookupTener,
} from "./fixtures/index.ts";

const id = "665f1c2ab3d4e5f6a7b8c901";
const text = "x".repeat(200);

describe("language schemas", () => {
  it.each(["es-ES", "pt-PT", "fr-FR"])("accepts %s", (code) => {
    expect(languageCodeSchema.parse(code)).toBe(code);
  });

  it.each(["es", "es-es", "ES-es", "spa-ES", "es-ESP", "", null, 5])(
    "rejects %j",
    (code) => {
      expect(languageCodeSchema.safeParse(code).success).toBe(false);
    },
  );

  it("validates the path parameter and the summary", () => {
    expect(languageParamsSchema.safeParse({ lang: "es-ES" }).success).toBe(
      true,
    );
    expect(languageParamsSchema.safeParse({ lang: "es" }).success).toBe(false);
    expect(
      languageSummarySchema.safeParse({ code: "es-ES", name: "Spanish" })
        .success,
    ).toBe(false);
  });
});

describe("enrollment schemas", () => {
  it.each(["A1", "A2", "B1", "B2", "C1"])("accepts level %s", (level) => {
    expect(cefrLevelSchema.parse(level)).toBe(level);
  });

  it.each(["C2", "a1", "", null])("rejects level %j", (level) => {
    expect(cefrLevelSchema.safeParse(level).success).toBe(false);
  });

  it("requires a language and a level to enroll", () => {
    expect(
      enrollmentCreateSchema.safeParse({ language: "es-ES", level: "A2" })
        .success,
    ).toBe(true);
    expect(
      enrollmentCreateSchema.safeParse({ language: "es-ES" }).success,
    ).toBe(false);
    expect(enrollmentCreateSchema.safeParse({ level: "A2" }).success).toBe(
      false,
    );
  });

  it("does not let a client choose path or placement", () => {
    expect(
      enrollmentCreateSchema.parse({
        language: "es-ES",
        level: "A2",
        path: "reader",
        placementCompletedAt: "2026-12-15T00:00:00.000Z",
      }),
    ).toStrictEqual({ language: "es-ES", level: "A2" });
  });

  it("allows a null placement and rejects an unknown path", () => {
    const enrollment = {
      language: "es-ES",
      level: "B1",
      path: "reader",
      placementCompletedAt: null,
    };
    expect(enrollmentSchema.parse(enrollment)).toStrictEqual(enrollment);
    expect(
      enrollmentSchema.safeParse({ ...enrollment, path: "expert" }).success,
    ).toBe(false);
    expect(
      enrollmentSchema.safeParse({ ...enrollment, placementCompletedAt: "x" })
        .success,
    ).toBe(false);
  });
});

describe("review schemas", () => {
  it("defaults and bounds the queue limit", () => {
    expect(reviewQueueQuerySchema.parse({})).toStrictEqual({ limit: 20 });
    expect(reviewQueueQuerySchema.parse({ limit: "50" })).toStrictEqual({
      limit: 50,
    });
    for (const limit of ["0", "51", "1.5", "abc"]) {
      expect(reviewQueueQuerySchema.safeParse({ limit }).success).toBe(false);
    }
  });

  it("ties a card's newness to its item id", () => {
    const [due] = reviewQueue.cards;
    expect(reviewCardSchema.safeParse(due).success).toBe(true);
    expect(reviewCardSchema.safeParse({ ...due, isNew: true }).success).toBe(
      false,
    );
    expect(
      reviewCardSchema.safeParse({ ...due, itemId: null, isNew: false })
        .success,
    ).toBe(false);
    expect(reviewCardSchema.safeParse({ ...due, pos: "NOUNISH" }).success).toBe(
      false,
    );
  });

  it("accepts a null gloss and rejects an empty one", () => {
    const [due] = reviewQueue.cards;
    expect(reviewCardSchema.safeParse({ ...due, gloss: null }).success).toBe(
      true,
    );
    expect(reviewCardSchema.safeParse({ ...due, gloss: "" }).success).toBe(
      false,
    );
  });

  it("caps the queue at 50 cards", () => {
    const [due] = reviewQueue.cards;
    expect(
      reviewQueueSchema.safeParse({
        cards: Array.from({ length: 50 }, () => due),
      }).success,
    ).toBe(true);
    expect(
      reviewQueueSchema.safeParse({
        cards: Array.from({ length: 51 }, () => due),
      }).success,
    ).toBe(false);
  });

  it("requires exactly one of itemId and lexemeId in an answer", () => {
    expect(reviewAnswerSchema.safeParse(reviewAnswerExisting).success).toBe(
      true,
    );
    expect(reviewAnswerSchema.safeParse(reviewAnswerNew).success).toBe(true);
    expect(
      reviewAnswerSchema.safeParse({
        ...reviewAnswerExisting,
        lexemeId: id,
      }).success,
    ).toBe(false);
    expect(
      reviewAnswerSchema.safeParse({ rating: "good", latencyMs: 10 }).success,
    ).toBe(false);
  });

  it.each([
    { ...reviewAnswerExisting, rating: "perfect" },
    { ...reviewAnswerExisting, latencyMs: -1 },
    { ...reviewAnswerExisting, latencyMs: 1.5 },
    { ...reviewAnswerExisting, itemId: "not-an-id" },
  ])("rejects answer %j", (answer) => {
    expect(reviewAnswerSchema.safeParse(answer).success).toBe(false);
  });

  it("does not let an answer carry its own due date", () => {
    expect(
      reviewAnswerSchema.parse({
        ...reviewAnswerExisting,
        due: "2030-01-01T00:00:00.000Z",
      }),
    ).toStrictEqual(reviewAnswerExisting);
  });

  it("validates a result", () => {
    expect(
      reviewResultSchema.safeParse({
        itemId: id,
        due: "2026-12-18T00:00:00.000Z",
      }).success,
    ).toBe(true);
    expect(
      reviewResultSchema.safeParse({ itemId: id, due: "soon" }).success,
    ).toBe(false);
  });
});

describe("reviewQueue fixture", () => {
  it("lists every due card before any new card", () => {
    const flags = reviewQueue.cards.map((card) => card.isNew);
    expect(flags).toStrictEqual([...flags].sort());
  });
});

describe("posSchema", () => {
  it("accepts whitespace tokens from the lemmatizer", () => {
    expect(posSchema.parse("SPACE")).toBe("SPACE");
    expect(posSchema.safeParse("space").success).toBe(false);
  });
});

describe("progressSummarySchema", () => {
  it("accepts a summary", () => {
    expect(progressSummarySchema.parse(progressSummary)).toStrictEqual(
      progressSummary,
    );
  });

  it.each([
    { ...progressSummary, dueToday: -1 },
    { ...progressSummary, estimatedKnownWords: 1.5 },
    { ...progressSummary, counts: { learning: 1 } },
    {
      ...progressSummary,
      reviewsLast7Days: [
        ...progressSummary.reviewsLast7Days,
        { day: "2026-12-16", count: 1 },
      ],
    },
    {
      ...progressSummary,
      reviewsLast7Days: progressSummary.reviewsLast7Days.map((entry) => ({
        ...entry,
        day: "15/12/2026",
      })),
    },
  ])("rejects %j", (summary) => {
    expect(progressSummarySchema.safeParse(summary).success).toBe(false);
  });
});

describe("articleCreateSchema", () => {
  it("accepts text with and without a title", () => {
    expect(articleCreateSchema.safeParse({ kind: "text", text }).success).toBe(
      true,
    );
    expect(articleCreateSchema.safeParse(articleCreateText).success).toBe(true);
  });

  it("measures length after trimming", () => {
    expect(
      articleCreateSchema.safeParse({
        kind: "text",
        text: `   ${"x".repeat(199)}   `,
      }).success,
    ).toBe(false);
    expect(
      articleCreateSchema.parse({ kind: "text", text: `  ${text}  ` }),
    ).toStrictEqual({ kind: "text", text });
  });

  it("enforces the 200 and 50,000 character bounds", () => {
    expect(
      articleCreateSchema.safeParse({ kind: "text", text: "x".repeat(199) })
        .success,
    ).toBe(false);
    expect(
      articleCreateSchema.safeParse({ kind: "text", text: "x".repeat(50_000) })
        .success,
    ).toBe(true);
    expect(
      articleCreateSchema.safeParse({ kind: "text", text: "x".repeat(50_001) })
        .success,
    ).toBe(false);
  });

  it.each([
    { kind: "link", url: "https://example.com/a" },
    { text },
    { kind: "text" },
    { kind: "text", text, title: "" },
    { kind: "text", text, title: "t".repeat(201) },
    "text",
    null,
  ])("rejects %j", (input) => {
    expect(articleCreateSchema.safeParse(input).success).toBe(false);
  });
});

describe("article read schemas", () => {
  it("accepts the recent sort and defaults to it", () => {
    expect(articleListQuerySchema.parse({})).toStrictEqual({ sort: "recent" });
    expect(
      articleListQuerySchema.safeParse({ sort: "recommended" }).success,
    ).toBe(false);
  });

  it("validates detail and token invariants", () => {
    expect(articleDetailSchema.parse(articleDetail)).toStrictEqual(
      articleDetail,
    );
    const [token] = articleDetail.tokens;
    expect(
      articleTokenSchema.safeParse({ ...token, end: token.start }).success,
    ).toBe(false);
    expect(articleTokenSchema.safeParse({ ...token, start: -1 }).success).toBe(
      false,
    );
    expect(
      articleTokenSchema.safeParse({ ...token, status: "mastered" }).success,
    ).toBe(false);
    expect(
      articleDetailSchema.safeParse({ ...articleDetail, knownRatio: 1.2 })
        .success,
    ).toBe(false);
  });

  it("allows a missing lexeme only as a null id", () => {
    const [token] = articleDetail.tokens;
    expect(
      articleTokenSchema.safeParse({ ...token, lexemeId: null }).success,
    ).toBe(true);
    const withoutLexeme: Record<string, unknown> = { ...token };
    delete withoutLexeme["lexemeId"];
    expect(articleTokenSchema.safeParse(withoutLexeme).success).toBe(false);
  });

  it("places every fixture token on the text it names", () => {
    const lemmas = [
      "Tuvimos",
      "una",
      "casa",
      "Corremos",
      "por",
      "el",
      "parque",
      "con",
      "Marta",
    ];
    expect(
      articleDetail.tokens.map((token) =>
        articleDetail.text.slice(token.start, token.end),
      ),
    ).toStrictEqual(lemmas);
  });

  it("validates path parameters", () => {
    expect(articleParamsSchema.safeParse({ lang: "es-ES", id }).success).toBe(
      true,
    );
    expect(
      articleParamsSchema.safeParse({ lang: "es-ES", id: "abc" }).success,
    ).toBe(false);
  });
});

describe("word schemas", () => {
  it.each(["known", "learning", "unknown", "ignored"])(
    "accepts %s",
    (status) => {
      expect(tokenStatusSchema.parse(status)).toBe(status);
    },
  );

  it("rejects an unknown status", () => {
    expect(tokenStatusSchema.safeParse("mastered").success).toBe(false);
  });

  it("validates lookups with and without a gloss", () => {
    expect(wordLookupSchema.parse(wordLookupTener)).toStrictEqual(
      wordLookupTener,
    );
    expect(
      wordLookupSchema.safeParse({ ...wordLookupTener, gloss: null }).success,
    ).toBe(true);
    expect(
      wordLookupSchema.safeParse({ ...wordLookupTener, gloss: "" }).success,
    ).toBe(false);
    expect(
      wordLookupSchema.safeParse({ ...wordLookupTener, lexemeId: "x" }).success,
    ).toBe(false);
  });

  it("validates item creation and word params", () => {
    expect(learnItemCreateSchema.safeParse({ lexemeId: id }).success).toBe(
      true,
    );
    expect(learnItemCreateSchema.safeParse({}).success).toBe(false);
    expect(learnItemCreateSchema.safeParse({ lexemeId: "x" }).success).toBe(
      false,
    );
    expect(
      wordParamsSchema.safeParse({ lang: "es-ES", lexemeId: id }).success,
    ).toBe(true);
    expect(
      wordParamsSchema.safeParse({ lang: "es", lexemeId: id }).success,
    ).toBe(false);
  });
});

describe("lemmatizer schemas", () => {
  const token = {
    text: "casa",
    lemma: "casa",
    pos: "NOUN",
    start: 0,
    end: 4,
    isAlpha: true,
    isPunct: false,
  };

  it("bounds the request text at 50,000 characters", () => {
    expect(
      lemmatizeRequestSchema.safeParse({
        language: "es-ES",
        text: "x".repeat(50_000),
      }).success,
    ).toBe(true);
    expect(
      lemmatizeRequestSchema.safeParse({
        language: "es-ES",
        text: "x".repeat(50_001),
      }).success,
    ).toBe(false);
    expect(
      lemmatizeRequestSchema.safeParse({ language: "es-ES", text: "" }).success,
    ).toBe(false);
    expect(
      lemmatizeRequestSchema.safeParse({ language: "Spanish", text: "hola" })
        .success,
    ).toBe(false);
  });

  it("keeps whitespace in the request text untouched", () => {
    expect(
      lemmatizeRequestSchema.parse({ language: "es-ES", text: "  hola  " })
        .text,
    ).toBe("  hola  ");
  });

  it("validates tokens and sentences in a response", () => {
    expect(lemmatizeTokenSchema.safeParse(token).success).toBe(true);
    for (const bad of [
      { ...token, end: 0 },
      { ...token, pos: "NOUNS" },
      { ...token, start: -1 },
      { ...token, isAlpha: "yes" },
      { ...token, lemma: "" },
    ]) {
      expect(lemmatizeTokenSchema.safeParse(bad).success).toBe(false);
    }
    expect(
      lemmatizeResponseSchema.safeParse({
        tokens: [token],
        sentences: [{ start: 0, end: 4 }],
      }).success,
    ).toBe(true);
    expect(
      lemmatizeResponseSchema.safeParse({
        tokens: [token],
        sentences: [{ start: 4, end: 4 }],
      }).success,
    ).toBe(false);
    expect(lemmatizeResponseSchema.safeParse({ tokens: [token] }).success).toBe(
      false,
    );
  });
});
