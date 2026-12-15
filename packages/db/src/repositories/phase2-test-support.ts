import type { Db } from "mongodb";
import { closeClients, getClient } from "../client.ts";
import { applyIndexes } from "../indexes.ts";
import type { FsrsCard } from "../schemas/learnerItems.ts";
import { testDatabaseUri, uniqueTestDatabaseName } from "../test-database.ts";

/** A unique real database with the index registry applied; dropped by `tearDown`. */
export const createTestDb = (prefix: string) => {
  const db: Db = getClient(testDatabaseUri()).db(
    uniqueTestDatabaseName(prefix),
  );
  return {
    db,
    setUp: async (): Promise<void> => {
      await applyIndexes(db);
    },
    tearDown: async (): Promise<void> => {
      await db.dropDatabase();
      await closeClients();
    },
  };
};

/** A new ts-fsrs card due at `due`. */
export const newCard = (
  due = new Date("2026-12-15T09:00:00.000Z"),
): FsrsCard => ({
  due,
  stability: 0,
  difficulty: 0,
  scheduled_days: 0,
  learning_steps: 0,
  reps: 0,
  lapses: 0,
  state: 0,
});
