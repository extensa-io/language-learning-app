import type {
  Db,
  IndexDescription,
  TimeSeriesCollectionOptions,
} from "mongodb";
import { apiKeysCollection } from "./schemas/apiKeys.ts";
import { articlesCollection } from "./schemas/articles.ts";
import { enrollmentsCollection } from "./schemas/enrollments.ts";
import { learnerItemsCollection } from "./schemas/learnerItems.ts";
import { lexemesCollection } from "./schemas/lexemes.ts";
import { reviewsCollection, reviewsTimeSeries } from "./schemas/reviews.ts";
import { usersCollection } from "./schemas/users.ts";

/** Indexes for one collection, applied by `pnpm db:migrate`, never at request time. */
export type CollectionIndexes = {
  readonly collection: string;
  /** Creates the collection as time-series when it does not exist yet. */
  readonly timeseries?: TimeSeriesCollectionOptions;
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
  {
    collection: lexemesCollection,
    indexes: [
      {
        key: { language: 1, lemma: 1, pos: 1 },
        name: "language_1_lemma_1_pos_1",
        unique: true,
      },
      { key: { language: 1, rank: 1 }, name: "language_1_rank_1" },
    ],
  },
  {
    collection: enrollmentsCollection,
    indexes: [
      {
        key: { userId: 1, language: 1 },
        name: "userId_1_language_1",
        unique: true,
      },
    ],
  },
  {
    collection: learnerItemsCollection,
    indexes: [
      {
        key: { userId: 1, kind: 1, itemId: 1 },
        name: "userId_1_kind_1_itemId_1",
        unique: true,
      },
      {
        key: { userId: 1, language: 1, "fsrs.due": 1 },
        name: "userId_1_language_1_fsrs.due_1",
      },
      // Review queue: due items in due order with the id as tie-breaker, so the
      // limit stops the scan without an in-memory sort.
      {
        key: { userId: 1, language: 1, kind: 1, "fsrs.due": 1, _id: 1 },
        name: "userId_1_language_1_kind_1_fsrs.due_1__id_1",
      },
      // Review queue: new words introduced today, counted from the index alone.
      {
        key: { userId: 1, language: 1, source: 1, createdAt: 1 },
        name: "userId_1_language_1_source_1_createdAt_1",
      },
    ],
  },
  {
    collection: reviewsCollection,
    timeseries: reviewsTimeSeries,
    indexes: [{ key: { "meta.userId": 1, ts: 1 }, name: "meta.userId_1_ts_1" }],
  },
  {
    collection: articlesCollection,
    indexes: [
      {
        key: { userId: 1, contentHash: 1 },
        name: "userId_1_contentHash_1",
        unique: true,
      },
      {
        key: { userId: 1, language: 1, createdAt: -1 },
        name: "userId_1_language_1_createdAt_-1",
      },
      // Article list: newest first with the id as tie-breaker, without an
      // in-memory sort.
      {
        key: { userId: 1, language: 1, createdAt: -1, _id: -1 },
        name: "userId_1_language_1_createdAt_-1__id_-1",
      },
    ],
  },
];

export type ApplyIndexesSummary = {
  readonly collections: number;
  readonly indexes: number;
};

/**
 * Creates time-series collections that do not exist yet, then every registered
 * index. Both steps are idempotent, so the migration can run repeatedly.
 */
export const applyIndexes = async (
  db: Db,
  registry: readonly CollectionIndexes[] = indexRegistry,
): Promise<ApplyIndexesSummary> => {
  let indexes = 0;
  for (const entry of registry) {
    if (entry.timeseries !== undefined) {
      const existing = await db
        .listCollections({ name: entry.collection }, { nameOnly: true })
        .toArray();
      if (existing.length === 0)
        await db.createCollection(entry.collection, {
          timeseries: entry.timeseries,
        });
    }
    if (entry.indexes.length === 0) continue;
    await db.collection(entry.collection).createIndexes([...entry.indexes]);
    indexes += entry.indexes.length;
  }
  return { collections: registry.length, indexes };
};
