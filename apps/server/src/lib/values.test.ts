import { describe, expect, it } from "vitest";
import {
  articleSourceSchema,
  articleTextMaxLength,
  articleTitleMaxLength,
  cefrLevelSchema,
  languageCodeSchema,
  learningPathSchema,
  posSchema,
  ratingSchema,
} from "@parlot/contracts";
import {
  articleSourceValueSchema,
  articleTextMaxChars,
  articleTitleMaxChars,
  cefrLevelValueSchema,
  languageCodeValueSchema,
  learningPathValueSchema,
  posValueSchema,
  ratingValueSchema,
} from "@parlot/db";

// packages/db mirrors these contract value sets; they must not drift.
describe("stored value sets match the contracts", () => {
  it.each([
    ["pos", posValueSchema.options, posSchema.options],
    ["cefr level", cefrLevelValueSchema.options, cefrLevelSchema.options],
    ["path", learningPathValueSchema.options, learningPathSchema.options],
    ["rating", ratingValueSchema.options, ratingSchema.options],
    [
      "article source",
      articleSourceValueSchema.options,
      articleSourceSchema.options,
    ],
  ])("%s", (_name, stored, contract) => {
    expect([...stored]).toStrictEqual([...contract]);
  });

  it("uses the same length limits", () => {
    expect(articleTextMaxChars).toBe(articleTextMaxLength);
    expect(articleTitleMaxChars).toBe(articleTitleMaxLength);
  });

  it.each(["es-ES", "pt-PT", "es", "ES-es", ""])(
    "agrees on language code %j",
    (code) => {
      expect(languageCodeValueSchema.safeParse(code).success).toBe(
        languageCodeSchema.safeParse(code).success,
      );
    },
  );
});
