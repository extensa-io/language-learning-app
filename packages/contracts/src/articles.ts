import { z } from "zod";
import { objectIdSchema, timestampSchema } from "./ids.ts";
import { languageCodeSchema } from "./languages.ts";
import { posSchema } from "./pos.ts";
import { tokenStatusSchema } from "./words.ts";

export const articlesRoute = "/api/learn/:lang/articles";
export const articleRoute = "/api/learn/:lang/articles/:id";
export const articlesPath = (language: string): string =>
  `/api/learn/${language}/articles`;
export const articlePath = (language: string, id: string): string =>
  `/api/learn/${language}/articles/${id}`;

export const articleTextMinLength = 200;
export const articleTextMaxLength = 50_000;
export const articleTitleMaxLength = 200;

/** A discriminated union so `{ kind: "link", url }` can be added later without a breaking change. */
export const articleCreateSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("text"),
    title: z.string().trim().min(1).max(articleTitleMaxLength).optional(),
    text: z.string().trim().min(articleTextMinLength).max(articleTextMaxLength),
  }),
]);

export type ArticleCreate = z.infer<typeof articleCreateSchema>;

export const articleSourceSchema = z.enum(["feed", "link", "text"]);

export type ArticleSource = z.infer<typeof articleSourceSchema>;

const knownRatioSchema = z.number().min(0).max(1);

export const articleListItemSchema = z.object({
  id: objectIdSchema,
  title: z.string().min(1).max(articleTitleMaxLength),
  source: articleSourceSchema,
  knownRatio: knownRatioSchema,
  newLemmaCount: z.number().int().min(0),
  wordCount: z.number().int().min(0),
  createdAt: timestampSchema,
});

export type ArticleListItem = z.infer<typeof articleListItemSchema>;

export const articleListQuerySchema = z.object({
  sort: z.literal("recent").default("recent"),
});

export type ArticleListQuery = z.infer<typeof articleListQuerySchema>;

export const articleListResponseSchema = z.object({
  articles: z.array(articleListItemSchema),
});

export type ArticleListResponse = z.infer<typeof articleListResponseSchema>;

export const articleTokenSchema = z
  .object({
    /** Offsets into `text` in UTF-16 code units, end exclusive. */
    start: z.number().int().min(0),
    end: z.number().int().min(1),
    lemma: z.string().min(1).max(100),
    pos: posSchema,
    /** `null` for lemmas missing from the lexicon, which are always `unknown`. */
    lexemeId: objectIdSchema.nullable(),
    status: tokenStatusSchema,
  })
  .refine((token) => token.end > token.start, {
    error: "A token must end after it starts.",
    path: ["end"],
  });

export type ArticleToken = z.infer<typeof articleTokenSchema>;

export const articleDetailSchema = z.object({
  id: objectIdSchema,
  title: z.string().min(1).max(articleTitleMaxLength),
  text: z.string().min(1).max(articleTextMaxLength),
  tokens: z.array(articleTokenSchema),
  knownRatio: knownRatioSchema,
});

export type ArticleDetail = z.infer<typeof articleDetailSchema>;

export const articleParamsSchema = z.object({
  lang: languageCodeSchema,
  id: objectIdSchema,
});

export type ArticleParams = z.infer<typeof articleParamsSchema>;
