import { describe, expect, it } from "vitest";
import {
  dummyPasswordHash,
  hashPassword,
  verifyAgainstDummy,
  verifyPassword,
} from "./password.ts";

const parameters = (hash: string): string =>
  hash.split("$").slice(1, 4).join("$");

describe("password hashing", () => {
  it("hashes with argon2id and verifies only the right password", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hash, "correct horse battery")).toBe(true);
    expect(await verifyPassword(hash, "wrong horse battery")).toBe(false);
  });

  it("treats a malformed stored hash as a mismatch", async () => {
    expect(await verifyPassword("not-a-hash", "anything")).toBe(false);
  });
});

describe("dummy verification for unknown emails", () => {
  it("uses the same argon2 parameters as real hashes", async () => {
    expect(parameters(dummyPasswordHash)).toBe(
      parameters(await hashPassword("x")),
    );
  });

  it("always fails", async () => {
    await expect(verifyAgainstDummy("")).resolves.toBe(false);
    await expect(verifyAgainstDummy("correct horse battery")).resolves.toBe(
      false,
    );
  });
});
