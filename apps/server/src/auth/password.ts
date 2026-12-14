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

/**
 * A fixed argon2id hash, with the same parameters as `hashPassword`, of a random
 * value that was discarded. Precomputed so even the first unknown-email login on a
 * fresh instance does only a verification, never an extra hash.
 */
export const dummyPasswordHash =
  "$argon2id$v=19$m=19456,t=2,p=1$Rlw1FlT4gZIehXa6F98BFQ$a21nh6QiClkrWHUXQ0B/v/9OdpRrpLsFQxXqzVQq0as";

/**
 * Spends the same verification work as a real check and always fails, so a login
 * for an unknown email takes as long as one for a known email.
 */
export const verifyAgainstDummy = async (password: string): Promise<false> => {
  await verifyPassword(dummyPasswordHash, password);
  return false;
};
