import { z } from "zod";
import { err, ok, type Result } from "@parlot/contracts";
import { localMasterKeySchema, mongoUriSchema } from "@parlot/db";

export const logLevelSchema = z.enum([
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
]);

export type LogLevel = z.infer<typeof logLevelSchema>;

export const envSchema = z.object({
  MONGODB_URI: mongoUriSchema,
  MONGODB_DB: z.string().regex(/^[A-Za-z0-9_-]{1,63}$/),
  APP_ORIGIN: z.url({ protocol: /^https?$/ }),
  LEMMATIZER_URL: z.url({ protocol: /^https?$/ }),
  // Same minimum as the lemmatizer, so a short token fails in both services.
  LEMMATIZER_TOKEN: z.string().min(16),
  // Signs session tokens; 32+ characters (for example: openssl rand -base64 48).
  SESSION_SECRET: z.string().min(32),
  // Base64 of 96 random bytes (for example: openssl rand -base64 96 | tr -d '\n').
  CSFLE_LOCAL_MASTER_KEY: localMasterKeySchema,
  // IAM user for the shared Amazon Bedrock account (bedrock:InvokeModel).
  AWS_ACCESS_KEY_ID: z.string().trim().min(16).max(128),
  AWS_SECRET_ACCESS_KEY: z.string().trim().min(16).max(128),
  AWS_REGION: z.string().regex(/^[a-z]{2}(-[a-z]+)+-\d$/),
  LOG_LEVEL: logLevelSchema.default("info"),
});

export type Env = z.infer<typeof envSchema>;

/** Names of the variables that are missing or invalid. Values are never included. */
export type EnvError = { readonly invalid: readonly string[] };

export const parseEnv = (
  source: Record<string, string | undefined>,
): Result<Env, EnvError> => {
  const parsed = envSchema.safeParse(source);
  if (parsed.success) return ok(parsed.data);
  const invalid = [
    ...new Set(parsed.error.issues.map((issue) => String(issue.path[0]))),
  ];
  return err({ invalid });
};

/** Message for a failed startup; names the variables only. */
export const envErrorMessage = (error: EnvError): string =>
  `Missing or invalid environment variables: ${error.invalid.join(", ")}`;
