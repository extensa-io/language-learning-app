import { z } from "zod";

export const lemmatizerHealthPath = "/api/lemmatize/health";

export const lemmatizerHealthResponseSchema = z.object({
  status: z.literal("ok"),
});

export type LemmatizerHealthResponse = z.infer<
  typeof lemmatizerHealthResponseSchema
>;
