import { hash, verify } from "@node-rs/argon2";

// The library defaults are argon2id with OWASP-recommended cost parameters.

/** Hashes a password with argon2id. */
export const hashPassword = (password: string): Promise<string> =>
  hash(password);

/** Verifies a password against a stored hash. A malformed hash counts as a mismatch. */
export const verifyPassword = async (
  passwordHash: string,
  password: string,
): Promise<boolean> => {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
};

let dummyHash: Promise<string> | undefined;

/**
 * Spends the same verification work as a real check and always fails, so a login
 * for an unknown email takes as long as one for a known email.
 */
export const verifyAgainstDummy = async (password: string): Promise<false> => {
  dummyHash ??= hashPassword("parlot-timing-equalizer");
  await verifyPassword(await dummyHash, password);
  return false;
};
