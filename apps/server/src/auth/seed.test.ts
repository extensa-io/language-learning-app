import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyIndexes,
  closeClients,
  createUsersRepository,
  getClient,
  testDatabaseUri,
  uniqueTestDatabaseName,
} from "@parlot/db";
import { verifyPassword } from "./password.ts";
import {
  canShowPassword,
  generatePassword,
  parseSeedEnv,
  seedAdmin,
} from "./seed.ts";

const db = getClient(testDatabaseUri()).db(uniqueTestDatabaseName("seed"));

beforeAll(async () => {
  await applyIndexes(db);
});

afterAll(async () => {
  await db.dropDatabase();
  await closeClients();
});

describe("seedAdmin", () => {
  it("creates the admin once and leaves it unchanged on later runs", async () => {
    const first = await seedAdmin(db, "Boot@Parlot.test");
    expect(first.status).toBe("created");
    if (first.status !== "created") return;
    expect(first.email).toBe("boot@parlot.test");

    const users = createUsersRepository(db);
    const admin = await users.findByEmail("boot@parlot.test");
    expect(admin).toMatchObject({ role: "admin", status: "active" });
    if (admin === null) return;
    expect(admin.passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(admin.passwordHash).not.toContain(first.password);
    expect(await verifyPassword(admin.passwordHash, first.password)).toBe(true);

    const second = await seedAdmin(db, "boot@parlot.test", () => {
      throw new Error("must not generate a password for an existing admin");
    });
    expect(second).toStrictEqual({
      status: "exists",
      email: "boot@parlot.test",
    });
    expect(await users.findByEmail("boot@parlot.test")).toStrictEqual(admin);
    expect(await db.collection("users").countDocuments()).toBe(1);
  });
});

describe("canShowPassword", () => {
  it("allows only an interactive terminal", () => {
    expect(canShowPassword({ isTTY: true })).toBe(true);
    expect(canShowPassword({ isTTY: false })).toBe(false);
    expect(canShowPassword({})).toBe(false);
  });
});

describe("generatePassword", () => {
  it("returns distinct 24-character url-safe passwords", () => {
    const a = generatePassword();
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(generatePassword()).not.toBe(a);
  });
});

describe("parseSeedEnv", () => {
  const valid = {
    MONGODB_URI: "mongodb://localhost:27017/?directConnection=true",
    MONGODB_DB: "parlot",
    BOOTSTRAP_ADMIN_EMAIL: "admin@parlot.test",
  };

  it("accepts a valid environment", () => {
    expect(parseSeedEnv(valid)).toStrictEqual({ ok: true, value: valid });
  });

  it("names invalid variables without echoing values", () => {
    const result = parseSeedEnv({
      ...valid,
      BOOTSTRAP_ADMIN_EMAIL: "not-an-email-s3cret",
      MONGODB_DB: undefined,
    });
    expect(result).toStrictEqual({
      ok: false,
      error: ["MONGODB_DB", "BOOTSTRAP_ADMIN_EMAIL"],
    });
    expect(JSON.stringify(result)).not.toContain("s3cret");
  });
});
