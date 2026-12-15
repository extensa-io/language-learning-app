import type { Db, IndexDescription } from "mongodb";
import { apiKeysCollection } from "./schemas/apiKeys.ts";
import { usersCollection } from "./schemas/users.ts";

/** Indexes for one collection, applied by `pnpm db:migrate`, never at request time. */
export type CollectionIndexes = {
  readonly collection: string;
  readonly indexes: readonly IndexDescription[];
};

/** The registry of index definitions. Collections add entries as they are introduced. */
export const indexRegistry: readonly CollectionIndexes[] = [
  {
    collection: usersCollection,
    indexes: [{ key: { email: 1 }, name: "email_1", unique: true }],
  },
  {
    collection: apiKeysCollection,
    indexes: [
      {
        key: { userId: 1, provider: 1 },
        name: "userId_1_provider_1",
        unique: true,
      },
    ],
  },
];

export type ApplyIndexesSummary = {
  readonly collections: number;
  readonly indexes: number;
};

/** Creates every registered index. `createIndexes` is idempotent for identical definitions. */
export const applyIndexes = async (
  db: Db,
  registry: readonly CollectionIndexes[] = indexRegistry,
): Promise<ApplyIndexesSummary> => {
  let indexes = 0;
  for (const entry of registry) {
    if (entry.indexes.length === 0) continue;
    await db.collection(entry.collection).createIndexes([...entry.indexes]);
    indexes += entry.indexes.length;
  }
  return { collections: registry.length, indexes };
};
