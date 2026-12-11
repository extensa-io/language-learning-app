import { z } from "zod";
import { closeClients, getClient } from "./client.ts";
import { applyIndexes, type ApplyIndexesSummary } from "./indexes.ts";
import { mongoUriSchema } from "./uri.ts";

const migrateEnvSchema = z.object({
  MONGODB_URI: mongoUriSchema,
  MONGODB_DB: z.string().regex(/^[A-Za-z0-9_-]{1,63}$/),
});

export type MigrateEnv = z.infer<typeof migrateEnvSchema>;

export type ParseMigrateEnvResult =
  | { readonly ok: true; readonly value: MigrateEnv }
  | { readonly ok: false; readonly error: readonly string[] };

/** Parses the migration environment. Failures name the variables, never their values. */
export const parseMigrateEnv = (
  source: Record<string, string | undefined>,
): ParseMigrateEnvResult => {
  const parsed = migrateEnvSchema.safeParse(source);
  if (parsed.success) return { ok: true, value: parsed.data };
  return {
    ok: false,
    error: [
      ...new Set(parsed.error.issues.map((issue) => String(issue.path[0]))),
    ],
  };
};

/** Applies the index registry to the configured database and closes the client. */
export const runMigration = async (
  env: MigrateEnv,
): Promise<ApplyIndexesSummary> => {
  try {
    return await applyIndexes(getClient(env.MONGODB_URI).db(env.MONGODB_DB));
  } finally {
    await closeClients();
  }
};
