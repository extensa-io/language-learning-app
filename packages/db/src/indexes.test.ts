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
  it("starts with an empty registry", () => {
    expect(indexRegistry).toStrictEqual([]);
  });

  it("applies the empty registry without creating anything", async () => {
    await expect(applyIndexes(db)).resolves.toStrictEqual({
      collections: 0,
      indexes: 0,
    });
    expect(await db.listCollections().toArray()).toStrictEqual([]);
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
});
