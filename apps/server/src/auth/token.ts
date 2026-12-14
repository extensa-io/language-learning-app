import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { objectIdSchema, roleSchema, type Role } from "@parlot/contracts";

export const sessionMaxAgeSeconds = 7 * 24 * 60 * 60;

const issuer = "parlot";
const audience = "parlot-session";
const algorithm = "HS256";

export type SessionClaims = {
  readonly userId: string;
  readonly role: Role;
  readonly tokenVersion: number;
};

const payloadSchema = z.object({
  sub: objectIdSchema,
  role: roleSchema,
  tv: z.number().int().nonnegative(),
});

const keyFor = (secret: string): Uint8Array => new TextEncoder().encode(secret);

/** Signs a session token carrying the user id, role and token version. */
export const signSessionToken = (
  claims: SessionClaims,
  secret: string,
  now: Date = new Date(),
): Promise<string> => {
  const issuedAt = Math.floor(now.getTime() / 1000);
  return new SignJWT({ role: claims.role, tv: claims.tokenVersion })
    .setProtectedHeader({ alg: algorithm })
    .setSubject(claims.userId)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + sessionMaxAgeSeconds)
    .sign(keyFor(secret));
};

/** Verifies signature, algorithm, issuer, audience and expiry. Any failure is `null`. */
export const verifySessionToken = async (
  token: string,
  secret: string,
): Promise<SessionClaims | null> => {
  try {
    const { payload } = await jwtVerify(token, keyFor(secret), {
      issuer,
      audience,
      algorithms: [algorithm],
    });
    const parsed = payloadSchema.safeParse(payload);
    if (!parsed.success) return null;
    return {
      userId: parsed.data.sub,
      role: parsed.data.role,
      tokenVersion: parsed.data.tv,
    };
  } catch {
    return null;
  }
};
