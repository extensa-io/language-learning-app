import { describe, expect, it } from "vitest";
import {
  emailSchema,
  loginPath,
  loginRequestSchema,
  logoutPath,
  mePath,
  meResponseSchema,
  meUpdateSchema,
  sessionUserSchema,
} from "./auth.ts";

const user = {
  id: "665f1c2ab3d4e5f6a7b8c902",
  email: "lea@parlot.test",
  displayName: "Léa",
  role: "learner",
};

describe("emailSchema", () => {
  it("trims and lowercases", () => {
    expect(emailSchema.parse("  Lea@Parlot.TEST ")).toBe("lea@parlot.test");
  });

  it.each(["", "lea", "lea@", "@parlot.test", "lea parlot@test.com", 42, null])(
    "rejects %j",
    (input) => {
      expect(emailSchema.safeParse(input).success).toBe(false);
    },
  );

  it("rejects addresses longer than 254 characters", () => {
    const long = `${"a".repeat(250)}@x.io`;
    expect(emailSchema.safeParse(long).success).toBe(false);
  });
});

describe("loginRequestSchema", () => {
  it("accepts an email and password, normalizing the email", () => {
    expect(
      loginRequestSchema.parse({
        email: "Lea@Parlot.test",
        password: "correct horse",
      }),
    ).toStrictEqual({ email: "lea@parlot.test", password: "correct horse" });
  });

  it("does not trim the password", () => {
    const body = { email: "lea@parlot.test", password: "  spaced  " };
    expect(loginRequestSchema.parse(body).password).toBe("  spaced  ");
  });

  it.each([
    { email: "lea@parlot.test", password: "" },
    { email: "lea@parlot.test", password: "x".repeat(257) },
    { email: "not-an-email", password: "correct horse" },
    { email: "lea@parlot.test" },
    { password: "correct horse" },
    { email: "lea@parlot.test", password: 12345678 },
    null,
  ])("rejects %j", (input) => {
    expect(loginRequestSchema.safeParse(input).success).toBe(false);
  });
});

describe("sessionUserSchema", () => {
  it("accepts a session user", () => {
    expect(sessionUserSchema.parse(user)).toStrictEqual(user);
  });

  it("strips fields outside the contract, such as secrets", () => {
    expect(
      sessionUserSchema.parse({
        ...user,
        passwordHash: "$argon2id$v=19$...",
        tokenVersion: 3,
      }),
    ).toStrictEqual(user);
  });

  it.each([
    { ...user, id: "not-an-object-id" },
    { ...user, id: "665F1C2AB3D4E5F6A7B8C902" },
    { ...user, role: "owner" },
    { ...user, displayName: "   " },
    { ...user, email: "nope" },
    { id: user.id, email: user.email, displayName: user.displayName },
  ])("rejects %j", (input) => {
    expect(sessionUserSchema.safeParse(input).success).toBe(false);
  });
});

describe("meResponseSchema", () => {
  it.each(["byok", "shared", "none"] as const)(
    "accepts ai source %s",
    (source) => {
      const body = { user, ai: { source } };
      expect(meResponseSchema.parse(body)).toStrictEqual(body);
    },
  );

  it.each([
    { user, ai: { source: "free" } },
    { user, ai: {} },
    { user },
    { ai: { source: "none" } },
  ])("rejects %j", (input) => {
    expect(meResponseSchema.safeParse(input).success).toBe(false);
  });
});

describe("meUpdateSchema", () => {
  it("trims the display name", () => {
    expect(meUpdateSchema.parse({ displayName: "  Léa  " })).toStrictEqual({
      displayName: "Léa",
    });
  });

  it("ignores attempts to change the role", () => {
    expect(
      meUpdateSchema.parse({ displayName: "Léa", role: "admin" }),
    ).toStrictEqual({ displayName: "Léa" });
  });

  it.each([
    {},
    { displayName: "" },
    { displayName: "   " },
    { displayName: "x".repeat(81) },
    { displayName: 7 },
  ])("rejects %j", (input) => {
    expect(meUpdateSchema.safeParse(input).success).toBe(false);
  });
});

describe("route paths", () => {
  it("exposes the auth and me routes", () => {
    expect([loginPath, logoutPath, mePath]).toStrictEqual([
      "/api/auth/login",
      "/api/auth/logout",
      "/api/me",
    ]);
  });
});
