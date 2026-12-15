import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import {
  sessionTokenAudience,
  sessionTokenIssuer,
  signSessionToken,
  verifySessionToken,
} from "./token.ts";

const secret = "test-session-secret-0123456789abcdef";
const claims = {
  userId: "665f1c2ab3d4e5f6a7b8c902",
  role: "learner",
  tokenVersion: 3,
} as const;
const key = new TextEncoder().encode(secret);

describe("session tokens", () => {
  it("round-trips the user id, role and token version", async () => {
    const token = await signSessionToken(claims, secret);
    expect(await verifySessionToken(token, secret)).toStrictEqual(claims);
  });

  it("rejects a correctly signed token without an expiry", async () => {
    const token = await new SignJWT({ role: "learner", tv: 3 })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(claims.userId)
      .setIssuer(sessionTokenIssuer)
      .setAudience(sessionTokenAudience)
      .setIssuedAt()
      .sign(key);
    expect(await verifySessionToken(token, secret)).toBeNull();
  });

  it("rejects a token for another audience", async () => {
    const token = await new SignJWT({ role: "learner", tv: 3 })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(claims.userId)
      .setIssuer(sessionTokenIssuer)
      .setAudience("someone-else")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(key);
    expect(await verifySessionToken(token, secret)).toBeNull();
  });

  it("rejects malformed claims", async () => {
    const token = await new SignJWT({ role: "owner", tv: -1 })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("not-an-object-id")
      .setIssuer(sessionTokenIssuer)
      .setAudience(sessionTokenAudience)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(key);
    expect(await verifySessionToken(token, secret)).toBeNull();
  });
});
