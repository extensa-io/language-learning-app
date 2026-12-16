import { MongoClient, ObjectId, type Document } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { applyIndexes } from "./indexes.ts";
import { importLexicon } from "./lexicon.ts";
import { createArticlesRepository } from "./repositories/articles.ts";
import { createLearnerItemsRepository } from "./repositories/learnerItems.ts";
import { createLexemesRepository } from "./repositories/lexemes.ts";
import { newCard } from "./repositories/phase2-test-support.ts";
import { articlesCollection } from "./schemas/articles.ts";
import { learnerItemsCollection } from "./schemas/learnerItems.ts";
import { testDatabaseUri, uniqueTestDatabaseName } from "./test-database.ts";

/**
 * Query plans of the review queue and article list against seeded data. The
 * repository methods run for real; their commands are captured from the driver
 * and explained, so the plans follow the code rather than a copy of its filters.
 */

const client = new MongoClient(testDatabaseUri(), { monitorCommands: true });
const db = client.db(uniqueTestDatabaseName("db_explain"));

const users = 20;
const lexemeCount = 5_000;
const itemsPerUser = 1_500;
const articlesPerUser = 150;
const language = "es-ES";
const now = new Date("2026-12-16T12:00:00.000Z");
const day = 86_400_000;

const captured: Document[] = [];
client.on("commandStarted", (event) => {
  if (
    event.databaseName === db.databaseName &&
    ["find", "aggregate", "count"].includes(event.commandName)
  )
    captured.push(event.command);
});

/** The query commands `run` sends to the server. */
const commandsOf = async (run: () => Promise<unknown>): Promise<Document[]> => {
  captured.splice(0);
  await run();
  return captured.splice(0);
};

/** The command without session and routing fields, ready to explain. */
const explainable = (command: Document): Document =>
  Object.fromEntries(
    Object.entries(command).filter(
      ([key]) => !key.startsWith("$") && key !== "lsid" && key !== "txnNumber",
    ),
  );

const explain = (command: Document): Promise<Document> =>
  db.command({ explain: explainable(command), verbosity: "executionStats" });

/** Every plan stage name in an explain document, classic or slot-based. */
const stagesOf = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(stagesOf);
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, inner]) =>
    key === "stage" && typeof inner === "string"
      ? [inner]
      : key === "rejectedPlans"
        ? []
        : stagesOf(inner),
  );
};

/** The first `executionStats` object in an explain document. */
const statsOf = (value: unknown): unknown => {
  if (value === null || typeof value !== "object") return undefined;
  const entries = Array.isArray(value)
    ? value.map((inner: unknown) => ["", inner] as const)
    : Object.entries(value);
  for (const [key, inner] of entries)
    if (key === "executionStats" && typeof inner === "object") return inner;
  for (const [, inner] of entries) {
    const found = statsOf(inner);
    if (found !== undefined) return found;
  }
  return undefined;
};

const executionStatsSchema = z.object({
  totalKeysExamined: z.number().default(0),
  totalDocsExamined: z.number().default(0),
  nReturned: z.number().default(0),
  executionTimeMillis: z.number().default(0),
});

type Plan = {
  readonly stages: string[];
  readonly keysExamined: number;
  readonly docsExamined: number;
  readonly returned: number;
  readonly millis: number;
};

/** Runs `run`, explains its single query command and summarizes the plan. */
const planOf = async (run: () => Promise<unknown>): Promise<Plan> => {
  const commands = await commandsOf(run);
  expect(commands).toHaveLength(1);
  const [command] = commands;
  if (command === undefined) throw new Error("no command captured");
  const explained = await explain(command);
  const stats = executionStatsSchema.parse(statsOf(explained) ?? {});
  return {
    stages: stagesOf(explained),
    keysExamined: stats.totalKeysExamined,
    docsExamined: stats.totalDocsExamined,
    returned: stats.nReturned,
    millis: stats.executionTimeMillis,
  };
};

const userIds = Array.from({ length: users }, () => new ObjectId());
const [userId] = userIds;
if (userId === undefined) throw new Error("no users");

const items = createLearnerItemsRepository(db);
const lexemes = createLexemesRepository(db);
const articles = createArticlesRepository(db);

beforeAll(async () => {
  await applyIndexes(db);
  await importLexicon(db, {
    language,
    entries: Array.from({ length: lexemeCount }, (_, i) => ({
      lemma: `palabra${String(i)}`,
      pos: "NOUN" as const,
      rank: i + 1,
      cefrBand: "B1" as const,
    })),
  });
  const lexemeIds = (
    await db
      .collection("lexemes")
      .find({ language }, { projection: { _id: 1 } })
      .sort({ rank: 1 })
      .toArray()
  ).map((doc) => doc._id);
  const sources = ["placement", "article", "review"] as const;
  await db.collection(learnerItemsCollection).insertMany(
    userIds.flatMap((owner) =>
      lexemeIds.slice(0, itemsPerUser).map((itemId, i) => {
        const createdAt = new Date(now.getTime() - (i % 30) * day);
        return {
          userId: owner,
          language,
          kind: "lexeme",
          itemId,
          source: sources[i % sources.length],
          // Half the items are due, spread over the past and next two weeks.
          fsrs: newCard(new Date(now.getTime() + ((i % 28) - 14) * day)),
          createdAt,
          updatedAt: createdAt,
        };
      }),
    ),
  );
  await db.collection(articlesCollection).insertMany(
    userIds.flatMap((owner, u) =>
      Array.from({ length: articlesPerUser }, (_, i) => {
        const hash = `${String(u).padStart(4, "0")}${String(i).padStart(60, "0")}`;
        return {
          userId: owner,
          language,
          source: "text",
          url: null,
          title: `Artículo ${String(i)}`,
          text: "Una casa grande.",
          contentHash: hash,
          analysisId: hash,
          // Some articles share a timestamp, so the id breaks ties.
          createdAt: new Date(now.getTime() - Math.floor(i / 2) * 60_000),
        };
      }),
    ),
  );
}, 60_000);

afterAll(async () => {
  await db.dropDatabase();
  await client.close();
});

const queueLimit = 20;
const listLimit = 100;

describe("review queue query plans", () => {
  it("reads due items in index order and stops at the limit", async () => {
    const plan = await planOf(() =>
      items.listDue(userId, language, now, queueLimit),
    );
    expect(plan.stages).not.toContain("COLLSCAN");
    expect(plan.stages).not.toContain("SORT");
    expect(plan.returned).toBe(queueLimit);
    expect(plan.docsExamined).toBeLessThanOrEqual(queueLimit);
  });

  it("counts today's new words from the index alone", async () => {
    const plan = await planOf(() =>
      items.countCreatedSince(
        userId,
        language,
        "review",
        new Date(now.getTime() - 3 * day),
      ),
    );
    expect(plan.stages).not.toContain("COLLSCAN");
    expect(plan.stages).toContain("COUNT_SCAN");
    expect(plan.docsExamined).toBe(0);
  });

  it("reads only the learner's own lexeme items", async () => {
    const plan = await planOf(() => items.lexemeIds(userId, language));
    expect(plan.stages).not.toContain("COLLSCAN");
    expect(plan.returned).toBe(itemsPerUser);
    expect(plan.docsExamined).toBe(itemsPerUser);
  });

  it("reads new lexemes in rank order and stops at the limit", async () => {
    const known = await items.lexemeIds(userId, language);
    const plan = await planOf(() =>
      lexemes.nextNew(language, 1_000, known, queueLimit),
    );
    expect(plan.stages).not.toContain("COLLSCAN");
    expect(plan.stages).not.toContain("SORT");
    expect(plan.returned).toBe(queueLimit);
  });
});

describe("article list query plan", () => {
  it("reads the newest articles in index order and stops at the limit", async () => {
    const plan = await planOf(() =>
      articles.listRecent(userId, language, listLimit),
    );
    expect(plan.stages).not.toContain("COLLSCAN");
    expect(plan.stages).not.toContain("SORT");
    expect(plan.returned).toBe(listLimit);
    expect(plan.docsExamined).toBe(listLimit);
  });
});
