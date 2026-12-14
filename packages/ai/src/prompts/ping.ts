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
  maxOutputTokens: 64,
  outputSchema: pingOutputSchema,
} as const;
