import { randomBytes } from "node:crypto";
import type { Db } from "mongodb";
import { z } from "zod";
import { emailSchema } from "@parlot/contracts";
import { createUsersRepository, mongoUriSchema } from "@parlot/db";
import { hashPassword } from "./password.ts";

const seedEnvSchema = z.object({
  MONGODB_URI: mongoUriSchema,
  MONGODB_DB: z.string().regex(/^[A-Za-z0-9_-]{1,63}$/),
  BOOTSTRAP_ADMIN_EMAIL: emailSchema,
});

export type SeedEnv = z.infer<typeof seedEnvSchema>;

export type ParseSeedEnvResult =
  | { readonly ok: true; readonly value: SeedEnv }
  | { readonly ok: false; readonly error: readonly string[] };

/** Parses the seed environment. Failures name the variables, never their values. */
export const parseSeedEnv = (
  source: Record<string, string | undefined>,
): ParseSeedEnvResult => {
  const parsed = seedEnvSchema.safeParse(source);
  if (parsed.success) return { ok: true, value: parsed.data };
  return {
    ok: false,
    error: [
      ...new Set(parsed.error.issues.map((issue) => String(issue.path[0]))),
    ],
  };
};

/**
 * The generated password is shown exactly once, so it may only go to an interactive
 * terminal: never to a pipe, file or CI log where it would be kept.
 */
export const canShowPassword = (stdout: {
  readonly isTTY?: boolean;
}): boolean => stdout.isTTY === true;

/** 18 random bytes as base64url: a 24-character password. */
export const generatePassword = (): string =>
  randomBytes(18).toString("base64url");

export type SeedAdminResult =
  | {
      readonly status: "created";
      readonly email: string;
      readonly password: string;
    }
  | { readonly status: "exists"; readonly email: string };

/**
 * Creates the bootstrap admin with a generated password. Does nothing when a user
 * with that email already exists, whatever its role.
 */
export const seedAdmin = async (
  db: Db,
  email: string,
  generate: () => string = generatePassword,
): Promise<SeedAdminResult> => {
  const users = createUsersRepository(db);
  if ((await users.findByEmail(email)) !== null)
    return { status: "exists", email };
  const password = generate();
  const created = await users.create({
    email,
    displayName: "Admin",
    passwordHash: await hashPassword(password),
    role: "admin",
  });
  if (!created.ok) return { status: "exists", email };
  return { status: "created", email: created.value.email, password };
};
