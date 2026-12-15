import { z } from "zod";
import { closeClients, getClient } from "./client.ts";
import {
  ensureKeyVault,
  localMasterKeySchema,
  type EnsureKeyVaultResult,
} from "./encryption.ts";
import { applyIndexes, type ApplyIndexesSummary } from "./indexes.ts";
import { mongoUriSchema } from "./uri.ts";

const migrateEnvSchema = z.object({
  MONGODB_URI: mongoUriSchema,
  MONGODB_DB: z.string().regex(/^[A-Za-z0-9_-]{1,63}$/),
  CSFLE_LOCAL_MASTER_KEY: localMasterKeySchema,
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

export type MigrationSummary = ApplyIndexesSummary & EnsureKeyVaultResult;

export type MigrationOptions = {
  /** Key vault namespace; tests use a unique one. Defaults to `encryption.__keyVault`. */
  readonly keyVaultNamespace?: string;
};

/**
 * Applies the index registry, prepares the key vault and its `byok` data key, and
 * closes the client.
 */
export const runMigration = async (
  env: MigrateEnv,
  options: MigrationOptions = {},
): Promise<MigrationSummary> => {
  try {
    const client = getClient(env.MONGODB_URI);
    const indexes = await applyIndexes(client.db(env.MONGODB_DB));
    const vault = await ensureKeyVault({
      client,
      masterKey: env.CSFLE_LOCAL_MASTER_KEY,
      ...(options.keyVaultNamespace === undefined
        ? {}
        : { keyVaultNamespace: options.keyVaultNamespace }),
    });
    return { ...indexes, ...vault };
  } finally {
    await closeClients();
  }
};
