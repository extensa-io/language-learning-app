import { z } from "zod";
import { languageCodeSchema } from "./languages.ts";
import { posSchema } from "./pos.ts";

export const lemmatizerHealthPath = "/api/lemmatize/health";

export const lemmatizerHealthResponseSchema = z.object({
  status: z.literal("ok"),
});

export type LemmatizerHealthResponse = z.infer<
  typeof lemmatizerHealthResponseSchema
>;

/** Internal endpoint. Requires the `LEMMATIZER_TOKEN` bearer secret; never called by the browser. */
export const lemmatizePath = "/api/lemmatize";

export const lemmatizeTextMaxLength = 50_000;

export const lemmatizeRequestSchema = z.object({
  language: languageCodeSchema,
  text: z.string().min(1).max(lemmatizeTextMaxLength),
});

export type LemmatizeRequest = z.infer<typeof lemmatizeRequestSchema>;

export const lemmatizeTokenSchema = z
  .object({
    text: z.string().min(1),
    lemma: z.string().min(1),
    pos: posSchema,
    start: z.number().int().min(0),
    end: z.number().int().min(1),
    isAlpha: z.boolean(),
    isPunct: z.boolean(),
  })
  .refine((token) => token.end > token.start, {
    error: "A token must end after it starts.",
    path: ["end"],
  });

export type LemmatizeToken = z.infer<typeof lemmatizeTokenSchema>;

export const lemmatizeSentenceSchema = z
  .object({
    start: z.number().int().min(0),
    end: z.number().int().min(1),
  })
  .refine((sentence) => sentence.end > sentence.start, {
    error: "A sentence must end after it starts.",
    path: ["end"],
  });

export const lemmatizeResponseSchema = z.object({
  tokens: z.array(lemmatizeTokenSchema),
  sentences: z.array(lemmatizeSentenceSchema),
});

export type LemmatizeResponse = z.infer<typeof lemmatizeResponseSchema>;
