import { randomUUID } from "node:crypto";
import { z } from "zod";
import { mongoUriSchema } from "./uri.ts";

export const defaultTestDatabaseUri =
  "mongodb://localhost:27017/?directConnection=true";

const testEnvSchema = z.object({ MONGODB_URI_TEST: mongoUriSchema.optional() });

export type TestDatabaseUriResult =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly error: "MONGODB_URI_TEST" };

/** Parses `MONGODB_URI_TEST`, defaulting to local atlas-local only when it is absent. */
export const parseTestDatabaseUri = (
  source: Record<string, string | undefined>,
): TestDatabaseUriResult => {
  const parsed = testEnvSchema.safeParse(source);
  if (!parsed.success) return { ok: false, error: "MONGODB_URI_TEST" };
  return {
    ok: true,
    value: parsed.data.MONGODB_URI_TEST ?? defaultTestDatabaseUri,
  };
};

/** Connection string for the test instance; throws naming the variable if it is invalid. */
export const testDatabaseUri = (): string => {
  const result = parseTestDatabaseUri(process.env);
  if (!result.ok)
    throw new Error(`Invalid environment variable: ${result.error}`);
  return result.value;
};

/** A database name unique to one test run, so concurrent runs never share data. */
export const uniqueTestDatabaseName = (prefix: string): string =>
  `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
