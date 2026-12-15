import { z } from "zod";

export const languagesPath = "/api/languages";

/** BCP 47 language with region, for example `es-ES`. Lemma identity includes it. */
export const languageCodeSchema = z.string().regex(/^[a-z]{2}-[A-Z]{2}$/, {
  error: "Use a language code such as es-ES.",
});

export type LanguageCode = z.infer<typeof languageCodeSchema>;

/** Path parameter shared by every `/api/learn/:lang/*` route. */
export const languageParamsSchema = z.object({ lang: languageCodeSchema });

export type LanguageParams = z.infer<typeof languageParamsSchema>;

export const languageSummarySchema = z.object({
  code: languageCodeSchema,
  name: z.string().min(1).max(80),
  nativeName: z.string().min(1).max(80),
});

export type LanguageSummary = z.infer<typeof languageSummarySchema>;

export const languageListResponseSchema = z.object({
  languages: z.array(languageSummarySchema),
});

export type LanguageListResponse = z.infer<typeof languageListResponseSchema>;
