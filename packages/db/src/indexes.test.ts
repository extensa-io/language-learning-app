import { afterAll, describe, expect, it } from "vitest";
import { closeClients, getClient } from "./client.ts";
import { applyIndexes, indexRegistry } from "./indexes.ts";
import { testDatabaseUri, uniqueTestDatabaseName } from "./test-database.ts";

const db = getClient(testDatabaseUri()).db(
  uniqueTestDatabaseName("db_indexes"),
);

afterAll(async () => {
  await db.dropDatabase();
  await closeClients();
});

describe("applyIndexes", () => {
  it("registers unique indexes on users and apiKeys", () => {
    expect(indexRegistry.slice(0, 2)).toStrictEqual([
      {
        collection: "users",
        indexes: [{ key: { email: 1 }, name: "email_1", unique: true }],
      },
      {
        collection: "apiKeys",
        indexes: [
          {
            key: { userId: 1, provider: 1 },
            name: "userId_1_provider_1",
            unique: true,
          },
        ],
      },
    ]);
  });

  it("applies an empty registry without creating anything", async () => {
    await expect(applyIndexes(db, [])).resolves.toStrictEqual({
      collections: 0,
      indexes: 0,
    });
    expect(await db.listCollections().toArray()).toStrictEqual([]);
  });

  it("applies the registry to the real test database", async () => {
    await expect(applyIndexes(db)).resolves.toStrictEqual({
      collections: 7,
      indexes: 10,
    });
    const emailIndex = (await db.collection("users").indexes()).find(
      (index) => index.name === "email_1",
    );
    expect(emailIndex?.unique).toBe(true);
    const keyIndex = (await db.collection("apiKeys").indexes()).find(
      (index) => index.name === "userId_1_provider_1",
    );
    expect(keyIndex).toMatchObject({
      key: { userId: 1, provider: 1 },
      unique: true,
    });
  });

  it("creates registered indexes and is idempotent", async () => {
    const registry = [
      {
        collection: "widgets",
        indexes: [{ key: { name: 1 }, name: "name_1", unique: true }],
      },
    ];
    await applyIndexes(db, registry);
    await expect(applyIndexes(db, registry)).resolves.toStrictEqual({
      collections: 1,
      indexes: 1,
    });
    const names = (await db.collection("widgets").indexes()).map(
      (index) => index.name,
    );
    expect(names).toContain("name_1");
  });

  it("creates reviews as a time-series collection, once", async () => {
    await applyIndexes(db);
    const [reviews] = await db
      .listCollections({ name: "reviews" }, { nameOnly: false })
      .toArray();
    expect(reviews?.type).toBe("timeseries");
    expect(reviews?.options?.["timeseries"]).toMatchObject({
      timeField: "ts",
      metaField: "meta",
    });
  });

  it.each([
    ["lexemes", "language_1_lemma_1_pos_1"],
    ["enrollments", "userId_1_language_1"],
    ["learnerItems", "userId_1_kind_1_itemId_1"],
    ["articles", "userId_1_contentHash_1"],
  ])("makes the %s identity index %s unique", async (collection, name) => {
    await applyIndexes(db);
    const index = (await db.collection(collection).indexes()).find(
      (candidate) => candidate.name === name,
    );
    expect(index?.unique).toBe(true);
  });
});
