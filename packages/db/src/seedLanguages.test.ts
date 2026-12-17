import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLanguagesRepository } from "./repositories/languages.ts";
import { createTestDb } from "./repositories/phase2-test-support.ts";
import { languagesCollection } from "./schemas/languages.ts";
import { seedLanguages } from "./seedLanguages.ts";

const ctx = createTestDb("db_languages");
const languages = createLanguagesRepository(ctx.db);

beforeAll(ctx.setUp);
afterAll(ctx.tearDown);

describe("seedLanguages", () => {
  it("enables es-ES, pt-PT and de-DE and is idempotent", async () => {
    await seedLanguages(ctx.db);
    const first = await ctx.db.collection(languagesCollection).find().toArray();
    await seedLanguages(ctx.db);
    const second = await ctx.db
      .collection(languagesCollection)
      .find()
      .toArray();

    expect(second).toHaveLength(5);
    const createdAt = (docs: typeof first): unknown[] =>
      docs.map((doc): unknown => doc["createdAt"]);
    expect(createdAt(second)).toStrictEqual(createdAt(first));
    // Sorted by name: German, Portuguese, Spanish.
    expect((await languages.listEnabled()).map((l) => l._id)).toStrictEqual([
      "de-DE",
      "pt-PT",
      "es-ES",
    ]);
  });

  it("stores the Spanish variant rules and model", async () => {
    await seedLanguages(ctx.db);
    const spanish = await languages.findEnabled("es-ES");
    expect(spanish?.spacyModel).toBe("es_core_news_sm");
    expect(spanish?.variantRules.map((rule) => rule.forbidden)).toContain(
      "computadora",
    );
    expect(await languages.findEnabled("fr-FR")).toBeNull();
    expect(await languages.findEnabled("it-IT")).toBeNull();
    expect(await languages.findEnabled("xx-XX")).toBeNull();
  });

  it("stores the Portuguese and German models", async () => {
    await seedLanguages(ctx.db);
    expect((await languages.findEnabled("pt-PT"))?.spacyModel).toBe(
      "pt_core_news_sm",
    );
    expect(await languages.findEnabled("de-DE")).toMatchObject({
      name: "German",
      nativeName: "Deutsch",
      spacyModel: "de_core_news_sm",
      variantRules: [],
    });
  });
});
