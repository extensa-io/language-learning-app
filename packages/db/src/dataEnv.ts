import { z } from "zod";
import { mongoUriSchema } from "./uri.ts";

const dataEnvSchema = z.object({
  MONGODB_URI: mongoUriSchema,
  MONGODB_DB: z.string().regex(/^[A-Za-z0-9_-]{1,63}$/),
});

export type DataEnv = z.infer<typeof dataEnvSchema>;

export type ParseDataEnvResult =
  | { readonly ok: true; readonly value: DataEnv }
  | { readonly ok: false; readonly error: readonly string[] };

/** Environment for the seed and import scripts. Failures name variables, never values. */
export const parseDataEnv = (
  source: Record<string, string | undefined>,
): ParseDataEnvResult => {
  const parsed = dataEnvSchema.safeParse(source);
  if (parsed.success) return { ok: true, value: parsed.data };
  return {
    ok: false,
    error: [
      ...new Set(parsed.error.issues.map((issue) => String(issue.path[0]))),
    ],
  };
};
