import { ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeClients, getClient } from "../client.ts";
import { applyIndexes } from "../indexes.ts";
import { usersCollection } from "../schemas/users.ts";
import { testDatabaseUri, uniqueTestDatabaseName } from "../test-database.ts";
import { createUsersRepository } from "./users.ts";

const db = getClient(testDatabaseUri()).db(uniqueTestDatabaseName("db_users"));
const users = createUsersRepository(db);

const newUser = (email: string) => ({
  email,
  displayName: "Léa",
  passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$stub",
  role: "learner" as const,
});

beforeAll(async () => {
  await applyIndexes(db);
});

afterAll(async () => {
  await db.dropDatabase();
  await closeClients();
});

describe("users repository", () => {
  it("creates an active learner without the shared key or a bumped token version", async () => {
    const result = await users.create(newUser("Create@Parlot.test"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      email: "create@parlot.test",
      status: "active",
      tokenVersion: 0,
      sharedKeyEnabled: false,
    });
    expect(await users.findById(result.value._id)).toStrictEqual(result.value);
  });

  it("creates a user with shared AI access in the same write when asked", async () => {
    const result = await users.create({
      ...newUser("shared@parlot.test"),
      sharedKeyEnabled: true,
    });
    if (!result.ok) throw new Error("expected a new user");
    expect(result.value).toMatchObject({
      sharedKeyEnabled: true,
      tokenVersion: 0,
    });
    expect(await users.findById(result.value._id)).toStrictEqual(result.value);
  });

  it("finds users by email case-insensitively", async () => {
    const created = await users.create(newUser("find@parlot.test"));
    if (!created.ok) throw new Error("setup failed");
    expect(await users.findByEmail("FIND@parlot.test")).toStrictEqual(
      created.value,
    );
  });

  it("returns a conflict for a taken email, ignoring case", async () => {
    await users.create(newUser("taken@parlot.test"));
    await expect(
      users.create(newUser("TAKEN@parlot.test")),
    ).resolves.toStrictEqual({ ok: false, error: "conflict" });
  });

  it("returns null for unknown ids and emails", async () => {
    expect(await users.findById(new ObjectId())).toBeNull();
    expect(await users.findByEmail("nobody@parlot.test")).toBeNull();
  });

  it("updates only the given user's display name", async () => {
    const a = await users.create(newUser("a@parlot.test"));
    const b = await users.create(newUser("b@parlot.test"));
    if (!a.ok || !b.ok) throw new Error("setup failed");

    const updated = await users.updateDisplayName(a.value._id, "Renamed");
    expect(updated?.displayName).toBe("Renamed");
    expect((await users.findById(b.value._id))?.displayName).toBe("Léa");
    expect(await users.updateDisplayName(new ObjectId(), "Ghost")).toBeNull();
  });

  it("rejects a stored document that fails the schema", async () => {
    const _id = new ObjectId();
    await db
      .collection(usersCollection)
      .insertOne({ _id, email: "broken@parlot.test", role: "owner" });
    try {
      await expect(users.findById(_id)).rejects.toThrow();
      await expect(users.list()).rejects.toThrow();
    } finally {
      await db.collection(usersCollection).deleteOne({ _id });
    }
  });
});

describe("users repository: admin operations", () => {
  it("lists users sorted by email", async () => {
    await users.create(newUser("zed@list.test"));
    await users.create(newUser("amy@list.test"));
    const emails = (await users.list()).map((u) => u.email);
    expect(emails).toStrictEqual([...emails].sort());
    expect(emails).toContain("amy@list.test");
    expect(emails).toContain("zed@list.test");
  });

  it("bumps the token version only when status or role changes", async () => {
    const created = await users.create(newUser("account@parlot.test"));
    if (!created.ok) throw new Error("setup failed");
    const id = created.value._id;

    const shared = await users.updateAccount(id, { sharedKeyEnabled: true });
    expect(shared).toMatchObject({ sharedKeyEnabled: true, tokenVersion: 0 });

    const sameRole = await users.updateAccount(id, { role: "learner" });
    expect(sameRole?.tokenVersion).toBe(0);

    const disabled = await users.updateAccount(id, { status: "disabled" });
    expect(disabled).toMatchObject({ status: "disabled", tokenVersion: 1 });

    const both = await users.updateAccount(id, {
      status: "active",
      role: "admin",
      sharedKeyEnabled: false,
    });
    expect(both).toMatchObject({
      status: "active",
      role: "admin",
      sharedKeyEnabled: false,
      tokenVersion: 2,
    });
  });

  it("returns null for an unknown id", async () => {
    expect(
      await users.updateAccount(new ObjectId(), { status: "disabled" }),
    ).toBeNull();
  });
});
