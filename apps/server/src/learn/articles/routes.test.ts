import type { FastifyInstance } from "fastify";
import { ObjectId } from "mongodb";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import {
  apiErrorSchema,
  articleDetailSchema,
  articleListItemSchema,
  articleListResponseSchema,
  articlePath,
  articlesPath,
  itemsPath,
  learnItemSchema,
  sessionCookieName,
  wordLookupSchema,
  wordPath,
  type LemmatizeResponse,
} from "@parlot/contracts";
import {
  articleAnalysesCollection,
  articlesCollection,
  createLexemesRepository,
  type UserDocument,
} from "@parlot/db";
import {
  appOrigin,
  createLearnTestContext,
  providerAnswer,
} from "../../lib/learn-test-context.ts";
import { analysisUnavailableMessage } from "./routes.ts";

const ctx = createLearnTestContext("learn_articles");
const lexemes = createLexemesRepository(ctx.db);

// A deterministic stand-in for spaCy: words and punctuation with known lemmas.
const lemmas: Record<string, [string, string]> = {
  tuvimos: ["tener", "VERB"],
  una: ["uno", "DET"],
  reunión: ["reunión", "NOUN"],
  de: ["de", "ADP"],
  madrugada: ["madrugada", "NOUN"],
  casa: ["casa", "NOUN"],
  es: ["ser", "AUX"],
  enorme: ["enorme", "ADJ"],
};

const fakeLemmatize = (text: string): LemmatizeResponse => {
  const tokens = [...text.matchAll(/\p{L}+|\d+|[^\s\p{L}\d]/gu)].map(
    (match) => {
      const word = match[0];
      const start = match.index;
      const isAlpha = /^\p{L}+$/u.test(word);
      const known = lemmas[word.toLowerCase()];
      const pos = !isAlpha
        ? /^\d+$/.test(word)
          ? "NUM"
          : "PUNCT"
        : known !== undefined
          ? known[1]
          : /^\p{Lu}/u.test(word)
            ? "PROPN"
            : "NOUN";
      return {
        text: word,
        lemma: known?.[0] ?? word.toLowerCase(),
        pos: pos as LemmatizeResponse["tokens"][number]["pos"],
        start,
        end: start + word.length,
        isAlpha,
        isPunct: pos === "PUNCT",
      };
    },
  );
  return { tokens, sentences: [{ start: 0, end: text.length }] };
};

// 6 counted words per sentence: tener, uno, reunión, de (known at B1), madrugada
// (unknown, rank 3000) and zorzal (not in the lexicon); Madrid is ignored but
// alphabetic, so each sentence has 7 words.
const sentence = "Tuvimos una reunión de madrugada zorzal Madrid. ";
const text = sentence.repeat(5).trim();

beforeAll(ctx.setUp);
beforeEach(() => {
  ctx.lemmatizer.calls.splice(0);
  ctx.lemmatizer.answerWith((_language, input) => fakeLemmatize(input));
});
afterEach(ctx.closeApps);
afterAll(ctx.tearDown);

type Session = { app: FastifyInstance; token: string; user: UserDocument };

const learner = async (email: string, enroll = true): Promise<Session> => {
  const user = await ctx.createUser(email, { sharedKeyEnabled: true });
  if (enroll) await ctx.enroll(user);
  const app = ctx.makeApp();
  return { app, user, token: await ctx.sessionCookie(app, email) };
};

const send = (
  { app, token }: Session,
  method: "GET" | "POST" | "DELETE",
  url: string,
  payload?: unknown,
) =>
  app.inject({
    method,
    url,
    cookies: { [sessionCookieName]: token },
    ...(method === "GET" ? {} : { headers: { origin: appOrigin } }),
    ...(payload === undefined ? {} : { payload: payload as object }),
  });

const post = (session: Session, body: unknown = { kind: "text", text }) =>
  send(session, "POST", articlesPath("es-ES"), body);

const lexemeId = async (lemma: string): Promise<string> => {
  const all = await lexemes.nextNew("es-ES", 0, [], 100);
  const found = all.find((l) => l.lemma === lemma);
  if (found === undefined) throw new Error(`missing ${lemma}`);
  return found._id.toHexString();
};

describe("POST /api/learn/:lang/articles", () => {
  it("stores pasted text and returns its list entry", async () => {
    const s = await learner("post@parlot.test");
    const response = await post(s, {
      kind: "text",
      title: "Una reunión",
      text,
    });
    expect(response.statusCode).toBe(201);
    const item = articleListItemSchema.parse(response.json());
    expect(item).toMatchObject({
      title: "Una reunión",
      source: "text",
      wordCount: 35,
    });
    // 4 of 6 counted words per sentence are known at B1.
    expect(item.knownRatio).toBeCloseTo(4 / 6);
    expect(item.newLemmaCount).toBe(2);
  });

  it("derives a title and returns the existing article for the same text", async () => {
    const s = await learner("dedupe@parlot.test");
    const own = `${text} Una casa es enorme.`;
    const first = await post(s, { kind: "text", text: own });
    expect(first.statusCode).toBe(201);
    const created = articleListItemSchema.parse(first.json());
    expect(created.title.startsWith("Tuvimos una reunión")).toBe(true);
    const again = await post(s, {
      kind: "text",
      text: `  ${own.replaceAll(" ", "  ")}\n`,
    });
    expect(again.statusCode).toBe(200);
    expect(articleListItemSchema.parse(again.json()).id).toBe(created.id);
    expect(ctx.lemmatizer.calls).toHaveLength(1);
  });

  it("shares one analysis between two users and keeps their articles apart", async () => {
    const lea = await learner("share-lea@parlot.test");
    const bruno = await learner("share-bruno@parlot.test");
    const shared = `${text} Una casa enorme.`;
    const a = articleListItemSchema.parse(
      (await post(lea, { kind: "text", text: shared })).json(),
    );
    const b = articleListItemSchema.parse(
      (await post(bruno, { kind: "text", text: shared })).json(),
    );
    expect(a.id).not.toBe(b.id);
    expect(ctx.lemmatizer.calls).toHaveLength(1);
    const analyses = await ctx.db
      .collection(articleAnalysesCollection)
      .find()
      .toArray();
    for (const analysis of analyses)
      expect(Object.keys(analysis)).not.toContain("userId");
    const owners = await ctx.db
      .collection(articlesCollection)
      .find({ _id: { $in: [new ObjectId(a.id), new ObjectId(b.id)] } })
      .toArray();
    expect(new Set(owners.map((o) => String(o["userId"])))).toStrictEqual(
      new Set([lea.user._id.toHexString(), bruno.user._id.toHexString()]),
    );
  });

  it("returns 502 and stores nothing when the lemmatizer fails", async () => {
    const s = await learner("lemmatizer-down@parlot.test");
    ctx.lemmatizer.answerWith(() => ({
      code: "lemmatizer_unavailable",
      reason: "status",
      status: 503,
    }));
    const response = await post(s, { kind: "text", text: `${text} Otra vez.` });
    expect(response.statusCode).toBe(502);
    expect(apiErrorSchema.parse(response.json())).toStrictEqual({
      code: "provider_error",
      message: analysisUnavailableMessage,
    });
    expect(
      await ctx.db
        .collection(articlesCollection)
        .countDocuments({ userId: s.user._id }),
    ).toBe(0);
  });

  it("rejects text that grows past 50,000 characters when normalized", async () => {
    const s = await learner("nfc-growth@parlot.test");
    // 25,002 characters as sent, 50,002 after NFC.
    const expanding = `x${"\u0344".repeat(25_001)}`;
    const response = await post(s, { kind: "text", text: expanding });
    expect(response.statusCode).toBe(400);
    expect(apiErrorSchema.parse(response.json()).code).toBe("validation_error");
    expect(ctx.lemmatizer.calls).toHaveLength(0);
  });

  it("caches no analysis whose spans do not match the text, and recovers on retry", async () => {
    const s = await learner("bad-spans@parlot.test");
    const own = `${text} Una casa grande.`;
    ctx.lemmatizer.answerWith((_language, input) => {
      const good = fakeLemmatize(input);
      const [first, ...rest] = good.tokens;
      if (first === undefined) return good;
      return { ...good, tokens: [{ ...first, end: 999_999 }, ...rest] };
    });
    expect((await post(s, { kind: "text", text: own })).statusCode).toBe(502);
    expect(
      await ctx.db
        .collection(articleAnalysesCollection)
        .countDocuments({ "tokens.end": 999_999 }),
    ).toBe(0);

    ctx.lemmatizer.answerWith((_language, input) => fakeLemmatize(input));
    const retry = await post(s, { kind: "text", text: own });
    expect(retry.statusCode).toBe(201);
    const { id } = articleListItemSchema.parse(retry.json());
    const detail = articleDetailSchema.parse(
      (await send(s, "GET", articlePath("es-ES", id))).json(),
    );
    expect(detail.tokens.every((t) => t.end <= detail.text.length)).toBe(true);
  });

  it("counts words whose lemma is too long to return", async () => {
    const s = await learner("long-lemma@parlot.test");
    const own = `${text} Una casa larga.`;
    ctx.lemmatizer.answerWith((_language, input) => {
      const good = fakeLemmatize(input);
      return {
        ...good,
        tokens: good.tokens.map((t) =>
          t.text === "larga" ? { ...t, lemma: "l".repeat(101) } : t,
        ),
      };
    });
    const item = articleListItemSchema.parse(
      (await post(s, { kind: "text", text: own })).json(),
    );
    // 35 words from the five sentences plus "Una casa larga".
    expect(item.wordCount).toBe(38);
  });

  it.each([
    ["too short", { kind: "text", text: "Hola." }],
    ["a link", { kind: "link", url: "https://example.com" }],
  ])("rejects %s", async (_name, body) => {
    const s = await learner(`reject-${_name.replace(" ", "-")}@parlot.test`);
    expect((await post(s, body)).statusCode).toBe(400);
  });

  it("needs an enrollment", async () => {
    const s = await learner("not-enrolled-articles@parlot.test", false);
    expect((await post(s)).statusCode).toBe(404);
  });
});

describe("GET /api/learn/:lang/articles", () => {
  it("lists the user's articles, newest first", async () => {
    const s = await learner("list@parlot.test");
    await post(s, { kind: "text", title: "Primero", text });
    await post(s, {
      kind: "text",
      title: "Segundo",
      text: `${text} Una casa.`,
    });
    const response = await send(s, "GET", articlesPath("es-ES"));
    expect(response.statusCode).toBe(200);
    const list = articleListResponseSchema.parse(response.json());
    expect(list.articles.map((a) => a.title)).toStrictEqual([
      "Segundo",
      "Primero",
    ]);
    expect(
      (await send(s, "GET", `${articlesPath("es-ES")}?sort=recommended`))
        .statusCode,
    ).toBe(400);
  });
});

describe("GET /api/learn/:lang/articles/:id", () => {
  it("returns tokens with statuses, ignored and missing lemmas included", async () => {
    const s = await learner("detail@parlot.test");
    const { id } = articleListItemSchema.parse((await post(s)).json());
    const response = await send(s, "GET", articlePath("es-ES", id));
    expect(response.statusCode).toBe(200);
    const detail = articleDetailSchema.parse(response.json());
    const byLemma = new Map(detail.tokens.map((t) => [t.lemma, t]));
    expect(byLemma.get("tener")?.status).toBe("known");
    expect(byLemma.get("madrugada")?.status).toBe("unknown");
    expect(byLemma.get("zorzal")).toMatchObject({
      status: "unknown",
      lexemeId: null,
    });
    // The shared analysis keeps only the tag of a proper noun, never the name.
    expect(byLemma.get("PROPN")).toMatchObject({
      pos: "PROPN",
      status: "ignored",
    });
    expect(byLemma.has("madrid")).toBe(false);
    expect(
      detail.tokens.every((t) => detail.text.slice(t.start, t.end).length > 0),
    ).toBe(true);
    expect(detail.tokens.some((t) => t.pos === "PUNCT")).toBe(false);
    expect(detail.knownRatio).toBeCloseTo(4 / 6);
  });

  it("shows a word as learning after it is added, on the next read", async () => {
    const s = await learner("add-word@parlot.test");
    const { id } = articleListItemSchema.parse((await post(s)).json());
    const madrugada = await lexemeId("madrugada");
    const added = await send(s, "POST", itemsPath("es-ES"), {
      lexemeId: madrugada,
    });
    expect(added.statusCode).toBe(201);
    const detail = articleDetailSchema.parse(
      (await send(s, "GET", articlePath("es-ES", id))).json(),
    );
    const statuses = detail.tokens
      .filter((t) => t.lexemeId === madrugada)
      .map((t) => t.status);
    expect(statuses).toHaveLength(5);
    expect(new Set(statuses)).toStrictEqual(new Set(["learning"]));
  });
});

describe("DELETE /api/learn/:lang/articles/:id", () => {
  it("deletes the user's article once", async () => {
    const s = await learner("delete@parlot.test");
    const { id } = articleListItemSchema.parse((await post(s)).json());
    const removed = await send(s, "DELETE", articlePath("es-ES", id));
    expect(removed.statusCode).toBe(204);
    expect(removed.body).toBe("");
    expect((await send(s, "DELETE", articlePath("es-ES", id))).statusCode).toBe(
      404,
    );
    expect((await send(s, "GET", articlePath("es-ES", id))).statusCode).toBe(
      404,
    );
  });
});

describe("words and items", () => {
  it("looks up a word with its gloss and status", async () => {
    const s = await learner("word@parlot.test");
    ctx.provider.answerWith((url) =>
      providerAnswer(
        url,
        JSON.stringify({
          glosses: [
            { lemma: "madrugada", pos: "NOUN", gloss: "early morning" },
          ],
        }),
      ),
    );
    const response = await send(
      s,
      "GET",
      wordPath("es-ES", await lexemeId("madrugada")),
    );
    expect(response.statusCode).toBe(200);
    expect(wordLookupSchema.parse(response.json())).toMatchObject({
      lemma: "madrugada",
      pos: "NOUN",
      gloss: "early morning",
      status: "unknown",
    });
  });

  it("returns 404 for an unknown lexeme or another language's id", async () => {
    const s = await learner("word-404@parlot.test");
    expect(
      (await send(s, "GET", wordPath("es-ES", new ObjectId().toHexString())))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await send(s, "POST", itemsPath("es-ES"), {
          lexemeId: new ObjectId().toHexString(),
        })
      ).statusCode,
    ).toBe(404);
  });

  it("adds a word idempotently", async () => {
    const s = await learner("items@parlot.test");
    const casa = await lexemeId("casa");
    const first = await send(s, "POST", itemsPath("es-ES"), { lexemeId: casa });
    const second = await send(s, "POST", itemsPath("es-ES"), {
      lexemeId: casa,
    });
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(200);
    const a = learnItemSchema.parse(first.json());
    expect(learnItemSchema.parse(second.json())).toStrictEqual(a);
    expect(a).toMatchObject({ lexemeId: casa, status: "learning" });
  });
});

describe("isolation between two users", () => {
  it("never lets one user reach the other's articles or items", async () => {
    const lea = await learner("iso-lea@parlot.test");
    const bruno = await learner("iso-bruno@parlot.test");
    const { id } = articleListItemSchema.parse((await post(lea)).json());
    const madrugada = await lexemeId("madrugada");
    await send(lea, "POST", itemsPath("es-ES"), { lexemeId: madrugada });

    expect(
      (await send(bruno, "GET", articlePath("es-ES", id))).statusCode,
    ).toBe(404);
    expect(
      (await send(bruno, "DELETE", articlePath("es-ES", id))).statusCode,
    ).toBe(404);
    expect(
      articleListResponseSchema.parse(
        (await send(bruno, "GET", articlesPath("es-ES"))).json(),
      ).articles,
    ).toStrictEqual([]);
    const word = wordLookupSchema.parse(
      (await send(bruno, "GET", wordPath("es-ES", madrugada))).json(),
    );
    expect(word.status).toBe("unknown");
    const brunoItem = learnItemSchema.parse(
      (
        await send(bruno, "POST", itemsPath("es-ES"), { lexemeId: madrugada })
      ).json(),
    );
    const leaItem = learnItemSchema.parse(
      (
        await send(lea, "POST", itemsPath("es-ES"), { lexemeId: madrugada })
      ).json(),
    );
    expect(brunoItem.itemId).not.toBe(leaItem.itemId);
    expect((await send(lea, "GET", articlePath("es-ES", id))).statusCode).toBe(
      200,
    );
  });
});
