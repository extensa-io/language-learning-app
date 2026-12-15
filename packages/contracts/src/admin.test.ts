import { describe, expect, it } from "vitest";
import {
  adminUserPath,
  adminUserRoute,
  adminUsersPath,
  userCreateSchema,
  userIdParamsSchema,
  userListResponseSchema,
  userSummarySchema,
  userUpdateSchema,
} from "./admin.ts";

const summary = {
  id: "665f1c2ab3d4e5f6a7b8c902",
  email: "lea@parlot.test",
  displayName: "Léa",
  role: "learner",
  status: "active",
  sharedKeyEnabled: true,
};

describe("userSummarySchema", () => {
  it("accepts account metadata", () => {
    expect(userSummarySchema.parse(summary)).toStrictEqual(summary);
  });

  it("strips anything beyond account metadata", () => {
    expect(
      userSummarySchema.parse({
        ...summary,
        passwordHash: "$argon2id$v=19$...",
        tokenVersion: 2,
        apiKeys: [{ provider: "openai" }],
      }),
    ).toStrictEqual(summary);
  });

  it.each([
    { ...summary, status: "suspended" },
    { ...summary, role: "owner" },
    { ...summary, sharedKeyEnabled: "yes" },
    { ...summary, id: "123" },
    { ...summary, email: "nope" },
  ])("rejects %j", (input) => {
    expect(userSummarySchema.safeParse(input).success).toBe(false);
  });
});

describe("userListResponseSchema", () => {
  it("accepts an empty and a populated list", () => {
    expect(userListResponseSchema.parse({ users: [] })).toStrictEqual({
      users: [],
    });
    expect(userListResponseSchema.parse({ users: [summary] })).toStrictEqual({
      users: [summary],
    });
  });

  it.each([{}, { users: [{ ...summary, role: "owner" }] }, [summary]])(
    "rejects %j",
    (input) => {
      expect(userListResponseSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe("userCreateSchema", () => {
  const create = {
    email: " New@Parlot.test",
    displayName: "New Learner",
    role: "learner",
    password: "twelve-chars",
  };

  it("accepts a new user and normalizes the email", () => {
    expect(userCreateSchema.parse(create)).toStrictEqual({
      ...create,
      email: "new@parlot.test",
    });
  });

  it("accepts a password of exactly 12 characters", () => {
    expect(
      userCreateSchema.safeParse({ ...create, password: "x".repeat(12) })
        .success,
    ).toBe(true);
  });

  it.each([
    { ...create, password: "x".repeat(11) },
    { ...create, password: "x".repeat(257) },
    { ...create, role: "owner" },
    { ...create, email: "nope" },
    { ...create, displayName: "" },
    { email: create.email, displayName: create.displayName, role: "learner" },
  ])("rejects %j", (input) => {
    expect(userCreateSchema.safeParse(input).success).toBe(false);
  });
});

describe("userUpdateSchema", () => {
  it.each([
    { status: "disabled" },
    { role: "admin" },
    { sharedKeyEnabled: false },
    { status: "active", role: "learner", sharedKeyEnabled: true },
  ])("accepts %j", (input) => {
    expect(userUpdateSchema.parse(input)).toStrictEqual(input);
  });

  it.each([
    {},
    { displayName: "Renamed" },
    { status: "suspended" },
    { role: "owner" },
    { sharedKeyEnabled: "true" },
    { status: undefined },
  ])("rejects %j", (input) => {
    expect(userUpdateSchema.safeParse(input).success).toBe(false);
  });
});

describe("userIdParamsSchema", () => {
  it("accepts an object id", () => {
    expect(userIdParamsSchema.parse({ id: summary.id })).toStrictEqual({
      id: summary.id,
    });
  });

  it.each([{ id: "abc" }, { id: "../users" }, {}])("rejects %j", (input) => {
    expect(userIdParamsSchema.safeParse(input).success).toBe(false);
  });
});

describe("route paths", () => {
  it("exposes the admin user routes", () => {
    expect(adminUsersPath).toBe("/api/admin/users");
    expect(adminUserRoute).toBe("/api/admin/users/:id");
    expect(adminUserPath(summary.id)).toBe(
      "/api/admin/users/665f1c2ab3d4e5f6a7b8c902",
    );
  });
});
