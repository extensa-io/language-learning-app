import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { FastifyInstance } from "fastify";
import { ObjectId } from "mongodb";
import { z } from "zod";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  adminUserRoute,
  adminUsersPath,
  articlesPath,
  itemsPath,
  learnItemSchema,
  reviewResultSchema,
  reviewsPath,
  sessionCookieName,
  type LemmatizeResponse,
} from "@parlot/contracts";
import {
  createLearnerItemsRepository,
  createLexemesRepository,
} from "@parlot/db";
import { applyRating } from "@parlot/engine";
import { adminPrefix } from "./admin/routes.ts";
import { engineCard } from "./learn/reviews/cards.ts";
import { appOrigin, createLearnTestContext } from "./lib/learn-test-context.ts";
import { captureLogs } from "./test-support.ts";

/**
 * Invariant checks that no single feature's tests cover: route surface, the
 * single path to model APIs, user content in logs, and engine-only scheduling.
 */

const ctx = createLearnTestContext("invariants");
const lexemes = createLexemesRepository(ctx.db);
const learnerItems = createLearnerItemsRepository(ctx.db);

/** Every run of letters is a noun whose lemma is its lowercase form. */
const nounsOnly = (_language: string, text: string): LemmatizeResponse => ({
  tokens: [...text.matchAll(/\p{L}+/gu)].map((match) => ({
    text: match[0],
    lemma: match[0].toLowerCase(),
    pos: "NOUN",
    start: match.index,
    end: match.index + match[0].length,
    isAlpha: true,
    isPunct: false,
  })),
  sentences: [{ start: 0, end: text.length }],
});

beforeAll(ctx.setUp);
beforeEach(() => {
  ctx.lemmatizer.answerWith(nounsOnly);
});
afterEach(async () => {
  vi.useRealTimers();
  await ctx.closeApps();
});
afterAll(ctx.tearDown);

const learner = async (app: FastifyInstance, email: string) => {
  const user = await ctx.createUser(email);
  await ctx.enroll(user);
  const token = await ctx.sessionCookie(app, email);
  const send = (method: "GET" | "POST", url: string, payload?: object) =>
    app.inject({
      method,
      url,
      headers: { origin: appOrigin },
      cookies: { [sessionCookieName]: token },
      ...(payload === undefined ? {} : { payload }),
    });
  return { user, send };
};

/** The method and URL of every route the app registers. */
const routesOf = async (app: FastifyInstance) => {
  const routes: { method: string; url: string }[] = [];
  app.addHook("onRoute", (route) => {
    for (const method of [route.method].flat())
      if (method !== "HEAD") routes.push({ method, url: route.url });
  });
  await app.ready();
  return routes;
};

describe("route surface (invariants 5 and 8)", () => {
  it("exposes only account routes under /api/admin", async () => {
    const routes = await routesOf(ctx.makeApp());
    const admin = routes.filter((route) => route.url.startsWith("/api/admin"));
    expect(admin.length).toBeGreaterThan(0);
    for (const route of admin)
      // The wildcard answers unknown admin paths for admins only (401/403 first).
      expect([adminUsersPath, adminUserRoute, `${adminPrefix}/*`]).toContain(
        route.url,
      );
  });

  it("has no route that addresses a shared article analysis directly", async () => {
    const routes = await routesOf(ctx.makeApp());
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) {
      expect(route.url).not.toMatch(/analys|hash/i);
    }
  });
});

// Source and manifests outside packages/ai must not reach a model API.
const repoRoot = resolve(import.meta.dirname, "../../..");
const modelPackages =
  /^(@ai-sdk\/|ai$|@aws-sdk\/client-bedrock|openai$|@anthropic-ai\/)/;
const modelHosts = /api\.openai\.com|api\.anthropic\.com|bedrock-runtime\./;

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === "dist" || name.startsWith("."))
      return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });

const workspaces = [
  "apps/server",
  "apps/web",
  "packages/contracts",
  "packages/db",
  "packages/engine",
];

const dependencyMapSchema = z.record(z.string(), z.string()).default({});
const manifestSchema = z.object({
  dependencies: dependencyMapSchema,
  devDependencies: dependencyMapSchema,
});

describe("single path to models (invariant 6)", () => {
  it("lists model SDKs as dependencies of packages/ai only", () => {
    for (const workspace of workspaces) {
      const manifest = manifestSchema.parse(
        JSON.parse(
          readFileSync(join(repoRoot, workspace, "package.json"), "utf8"),
        ),
      );
      const names = [
        ...Object.keys(manifest.dependencies),
        ...Object.keys(manifest.devDependencies),
      ];
      expect(
        names.filter((name) => modelPackages.test(name)),
        workspace,
      ).toStrictEqual([]);
    }
  });

  it("never imports a model SDK or calls a model host outside packages/ai", () => {
    const offenders = [...workspaces, "api", "scripts"]
      .flatMap((dir) => filesUnder(join(repoRoot, dir)))
      .filter((path) => /\.(ts|tsx)$/.test(path) && !/test/.test(path))
      .filter((path) => {
        const source = readFileSync(path, "utf8");
        const imports = [
          ...source.matchAll(
            /from\s+["']([^"']+)["']|import\(["']([^"']+)["']\)/g,
          ),
        ].map((match) => match[1] ?? match[2] ?? "");
        return (
          imports.some((name) => modelPackages.test(name)) ||
          modelHosts.test(source)
        );
      })
      .map((path) => relative(repoRoot, path));
    expect(offenders).toStrictEqual([]);
  });
});

describe("user content stays out of logs (invariant 3)", () => {
  it("logs neither the password nor article text on login, ingestion and its failure", async () => {
    const logs = captureLogs();
    const app = ctx.makeApp(logs);
    const { send } = await learner(app, "quiet-logs@parlot.test");
    const secretWord = "Zorzalitoconfidencial";
    const text = `${secretWord} vive en una casa grande. `.repeat(10);

    expect(
      (await send("POST", articlesPath("es-ES"), { kind: "text", text }))
        .statusCode,
    ).toBe(201);
    ctx.lemmatizer.answerWith(() => ({
      code: "lemmatizer_unavailable",
      reason: "timeout",
    }));
    const failed = await send("POST", articlesPath("es-ES"), {
      kind: "text",
      text: `${text} Otra vez.`,
    });
    expect(failed.statusCode).toBe(502);

    const written = logs.text();
    expect(written).toContain("articles: lemmatizer unavailable");
    expect(written).not.toContain(secretWord);
    expect(written).not.toContain("correct horse battery");
  });
});

describe("engine-only scheduling (invariant 13)", () => {
  it("stores exactly the card the FSRS engine computes for the rating", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T12:00:00.000Z"));
    const app = ctx.makeApp();
    const { user, send } = await learner(app, "engine-only@parlot.test");
    const [lexeme] = await lexemes.nextNew("es-ES", 0, [], 1);
    if (lexeme === undefined) throw new Error("no lexeme seeded");
    const created = learnItemSchema.parse(
      (
        await send("POST", itemsPath("es-ES"), {
          lexemeId: lexeme._id.toHexString(),
        })
      ).json(),
    );
    const itemId = ObjectId.createFromHexString(created.itemId);

    // Steps stay inside the 7-day session lifetime.
    for (const [hours, rating] of [
      [1, "good"],
      [30, "hard"],
      [90, "again"],
    ] as const) {
      vi.setSystemTime(new Date(Date.now() + hours * 3_600_000));
      const before = await learnerItems.findById(user._id, "es-ES", itemId);
      if (before === null) throw new Error("item missing");
      const expected = applyRating(engineCard(before.fsrs), rating, new Date());

      const response = await send("POST", reviewsPath("es-ES"), {
        itemId: created.itemId,
        rating,
        latencyMs: 1_000,
      });
      expect(response.statusCode, response.body).toBe(200);
      const result = reviewResultSchema.parse(response.json());
      const after = await learnerItems.findById(user._id, "es-ES", itemId);

      expect(after?.fsrs).toMatchObject(expected);
      expect(result.due).toBe(expected.due.toISOString());
    }
  });
});
