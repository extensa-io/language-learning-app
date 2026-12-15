import { z } from "zod";
import { languageCodeValueSchema } from "./values.ts";

export const languagesCollection = "languages";

/** A regional usage the generated content must avoid, with the preferred form. */
export const variantRuleSchema = z.object({
  forbidden: z.string().min(1),
  preferred: z.string().min(1).nullable(),
  note: z.string().min(1),
});

export type VariantRule = z.infer<typeof variantRuleSchema>;

/** A supported language, keyed by its code (`es-ES`). Shared: holds no user data. */
export const languageDocumentSchema = z.object({
  _id: languageCodeValueSchema,
  name: z.string().min(1).max(80),
  nativeName: z.string().min(1).max(80),
  spacyModel: z.string().regex(/^[a-z]{2}_core_[a-z]+_(sm|md|lg)$/),
  variantRules: z.array(variantRuleSchema),
  enabled: z.boolean(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type LanguageDocument = z.infer<typeof languageDocumentSchema>;
