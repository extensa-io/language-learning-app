import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createGateway, taskModels } from "@parlot/ai";
import {
  createApiKeysRepository,
  createFieldEncryption,
  createLexemesRepository,
  lexemesCollection,
  type LexemeDocument,
} from "@parlot/db";
import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import {
  createLearnTestContext,
  errorAnswer,
  providerAnswer,
} from "../lib/learn-test-context.ts";
import { bedrock, providerStub } from "../me/test-context.ts";
import { createGlossFiller } from "./glosses.ts";

const ctx = createLearnTestContext("learn_glosses");
const lexemes = createLexemesRepository(ctx.db);
const provider = providerStub();
const apiKeys = createApiKeysRepository(
  ctx.db,
  createFieldEncryption({
    client: ctx.db.client,
    masterKey: randomBytes(96),
    keyVaultNamespace: `${ctx.db.databaseName}_vault.__keyVault`,
  }),
);
const filler = createGlossFiller({
  gateway: createGateway({ bedrock, fetch: provider.fetch, maxRetries: 0 }),
  apiKeys,
  lexemes,
  languageName: () => Promise.resolve("Spanish"),
});

beforeAll(ctx.setUp);
afterAll(ctx.tearDown);
beforeEach(async () => {
  provider.calls.splice(0);
  await ctx.db
    .collection(lexemesCollection)
    .updateMany({}, { $set: { glosses: {} } });
});

const spanish = async (...lemmas: string[]): Promise<LexemeDocument[]> => {
  const all = await lexemes.nextNew("es-ES", 0, [], 100);
  return all.filter((lexeme) => lemmas.includes(lexeme.lemma));
};

const answer = (glosses: { lemma: string; pos: string; gloss: string }[]) => {
  provider.answerWith((url) =>
    providerAnswer(url, JSON.stringify({ glosses })),
  );
};

describe("gloss filler", () => {
  it("generates missing glosses in one call and caches them without user data", async () => {
    const user = await ctx.createUser("gloss-shared@parlot.test", {
      sharedKeyEnabled: true,
    });
    const words = await spanish("tener", "casa");
    answer([
      { lemma: "tener", pos: "VERB", gloss: "to have" },
      { lemma: "casa", pos: "NOUN", gloss: "house" },
    ]);

    const glosses = await filler.fill(user, words);

    expect(provider.calls).toHaveLength(1);
    expect([...glosses.values()].sort()).toStrictEqual(["house", "to have"]);
    const stored = await ctx.db
      .collection(lexemesCollection)
      .find({ lemma: { $in: ["tener", "casa"] } })
      .toArray();
    for (const doc of stored) {
      expect(doc["glosses"]).toMatchObject({
        en: { model: taskModels.gloss.bedrock },
      });
      expect(JSON.stringify(doc)).not.toContain(user._id.toHexString());
      expect(Object.keys(doc)).not.toContain("userId");
    }
  });

  it("uses cached glosses without calling the gateway", async () => {
    const user = await ctx.createUser("gloss-cached@parlot.test", {
      sharedKeyEnabled: true,
    });
    answer([{ lemma: "tener", pos: "VERB", gloss: "to have" }]);
    await filler.fill(user, await spanish("tener"));
    provider.calls.splice(0);

    const glosses = await filler.fill(user, await spanish("tener"));
    expect(provider.calls).toHaveLength(0);
    expect([...glosses.values()]).toStrictEqual(["to have"]);
  });

  it("does not cache output that fails the schema", async () => {
    const user = await ctx.createUser("gloss-invalid@parlot.test", {
      sharedKeyEnabled: true,
    });
    answer([
      {
        lemma: "reunión",
        pos: "NOUN",
        gloss: "a gathering of people for a long formal discussion",
      },
    ]);
    const failures: unknown[] = [];

    const glosses = await filler.fill(user, await spanish("reunión"), (f) =>
      failures.push(f),
    );

    expect([...glosses.values()]).toStrictEqual([null]);
    expect(failures).toStrictEqual([
      { code: "provider_error", reason: "invalid_output" },
    ]);
    const [stored] = await spanish("reunión");
    expect(stored?.glosses).toStrictEqual({});
  });

  it("leaves glosses null when the user has no AI source", async () => {
    const user = await ctx.createUser("gloss-none@parlot.test");
    const failures: unknown[] = [];
    const glosses = await filler.fill(user, await spanish("casa"), (f) =>
      failures.push(f),
    );
    expect([...glosses.values()]).toStrictEqual([null]);
    expect(provider.calls).toHaveLength(0);
    expect(failures).toStrictEqual([{ code: "needs_api_key" }]);
  });

  it("leaves glosses null when the provider fails", async () => {
    const user = await ctx.createUser("gloss-down@parlot.test", {
      sharedKeyEnabled: true,
    });
    provider.answerWith(() => errorAnswer(500));
    const glosses = await filler.fill(user, await spanish("madrugada"));
    expect([...glosses.values()]).toStrictEqual([null]);
  });

  it("keeps lemmas the model skipped as null and ignores lemmas it was not asked", async () => {
    const user = await ctx.createUser("gloss-partial@parlot.test", {
      sharedKeyEnabled: true,
    });
    answer([
      { lemma: "uno", pos: "DET", gloss: "a, one" },
      { lemma: "ser", pos: "AUX", gloss: "to be" },
    ]);
    const words = await spanish("uno", "de");
    const glosses = await filler.fill(user, words);
    const byLemma = new Map(
      words.map((w) => [w.lemma, glosses.get(w._id.toHexString())]),
    );
    expect(byLemma).toStrictEqual(
      new Map([
        ["de", null],
        ["uno", "a, one"],
      ]),
    );
    const [ser] = await spanish("ser");
    expect(ser?.glosses).toStrictEqual({});
  });

  it("generates glosses for one language per call", async () => {
    const user = await ctx.createUser("gloss-mixed@parlot.test", {
      sharedKeyEnabled: true,
    });
    const [casa] = await spanish("casa");
    if (casa === undefined) throw new Error("missing casa");
    const french = { ...casa, _id: new ObjectId(), language: "fr-FR" };
    answer([{ lemma: "casa", pos: "NOUN", gloss: "house" }]);

    const glosses = await filler.fill(user, [casa, french]);

    expect(provider.calls).toHaveLength(1);
    expect(glosses.get(casa._id.toHexString())).toBe("house");
    expect(glosses.get(french._id.toHexString())).toBeNull();
  });
});
