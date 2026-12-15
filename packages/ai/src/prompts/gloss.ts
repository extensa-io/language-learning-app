import { z } from "zod";

/** Most lemmas sent in one `gloss` call. */
export const glossBatchMax = 50;

/** Longest gloss in words; longer answers fail the output schema. */
export const glossMaxWords = 8;

const posTagSchema = z.string().regex(/^[A-Z]{1,6}$/);

export const glossInputSchema = z.strictObject({
  /** BCP 47 code with region, for example `es-ES`. */
  language: z.string().regex(/^[a-z]{2}-[A-Z]{2}$/),
  languageName: z.string().min(1).max(80),
  lemmas: z
    .array(
      z.strictObject({ lemma: z.string().min(1).max(100), pos: posTagSchema }),
    )
    .min(1)
    .max(glossBatchMax),
});

export type GlossInput = z.infer<typeof glossInputSchema>;

const glossTextSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((text) => text.split(/\s+/).length <= glossMaxWords, {
    error: `A gloss has at most ${String(glossMaxWords)} words.`,
  });

export const glossOutputSchema = z.strictObject({
  glosses: z
    .array(
      z.strictObject({
        lemma: z.string().min(1).max(100),
        pos: posTagSchema,
        gloss: glossTextSchema,
      }),
    )
    .max(glossBatchMax),
});

export type GlossOutput = z.infer<typeof glossOutputSchema>;

export const glossPromptVersion = 1;

/** Versioned prompt for the `gloss` task. Bump `glossPromptVersion` on any change. */
export const glossPrompt = (input: GlossInput) =>
  ({
    task: "gloss",
    version: glossPromptVersion,
    system: [
      "You write short English glosses for a language learning app.",
      `Each gloss is the most common English meaning of the lemma for its part of speech, at most ${String(glossMaxWords)} words.`,
      'Verbs start with "to". Give no examples, notes or alternatives beyond a short comma-separated list.',
      "Return one entry for every lemma you were given, with its lemma and pos copied exactly.",
    ].join(" "),
    prompt: [
      `Language: ${input.languageName} (${input.language}).`,
      "Lemmas as JSON (lemma, universal part-of-speech tag):",
      JSON.stringify(input.lemmas),
    ].join("\n"),
    maxOutputTokens: 4096,
    providerOptions: {
      openai: { reasoningEffort: "none" },
      anthropic: { effort: "low" },
    },
    outputSchema: glossOutputSchema,
  }) as const;
