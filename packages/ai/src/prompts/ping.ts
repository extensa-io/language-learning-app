import { z } from "zod";

/** The only acceptable answer to `ping`; anything else counts as invalid output. */
export const pingOutputSchema = z.strictObject({ reply: z.literal("pong") });

export type PingOutput = z.infer<typeof pingOutputSchema>;

/** Versioned prompt for the `ping` connectivity task. Bump the version on any change. */
export const pingPrompt = {
  task: "ping",
  version: 1,
  system:
    "You are a connectivity check for a language learning app. Respond only with the requested JSON object.",
  prompt: 'Reply with the JSON object {"reply":"pong"}.',
  // Headroom for models that think before answering; reasoning is also turned down.
  maxOutputTokens: 1024,
  providerOptions: {
    openai: { reasoningEffort: "none" },
    anthropic: { effort: "low" },
    amazonBedrock: {
      additionalModelRequestFields: { output_config: { effort: "low" } },
    },
  },
  outputSchema: pingOutputSchema,
} as const;
