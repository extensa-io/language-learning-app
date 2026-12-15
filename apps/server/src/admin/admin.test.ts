import type { FastifyInstance } from "fastify";
import { ObjectId } from "mongodb";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  adminUserPath,
  adminUsersPath,
  apiErrorSchema,
  loginPath,
  mePath,
  sessionCookieName,
  userListResponseSchema,
  userSummarySchema,
} from "@parlot/contracts";
import {
  applyIndexes,
  closeClients,
  createUsersRepository,
  getClient,
  testDatabaseUri,
  uniqueTestDatabaseName,
} from "@parlot/db";
import { buildApp } from "../app.ts";
import { hashPassword, verifyPassword } from "../auth/password.ts";

const appOrigin = "http://localhost:5173";
const sessionSecret = "test-session-secret-0123456789abcdef";
const db = getClient(testDatabaseUri()).db(uniqueTestDatabaseName("admin"));
const users = createUsersRepository(db);
const password = "correct horse battery";

const summaryKeys = [
  "displayName",
  "email",
  "id",
  "role",
  "sharedKeyEnabled",
  "status",
];

const createUser = async (
  email: string,
  role: "admin" | "learner" = "learner",
) => {
  const result = await users.create({
    email,
    displayName: email.split("@")[0] ?? "User",
    passwordHash: await hashPassword(password),
    role,
  });
  if (!result.ok) throw new Error(`could not create ${email}`);
  return result.value;
};

let admin: Awaited<ReturnType<typeof createUser>>;
let learner: Awaited<ReturnType<typeof createUser>>;

const apps: FastifyInstance[] = [];
const makeApp = (): FastifyInstance => {
  const app = buildApp({
    db,
    version: "test",
    logLevel: "silent",
    accounts: { sessionSecret, appOrigin },
  });
  apps.push(app);
  return app;
};

const sessionFor = async (app: FastifyInstance, email: string) => {
  const response = await app.inject({
    method: "POST",
    url: loginPath,
    headers: { origin: appOrigin },
    payload: { email, password },
  });
  const cookie = response.cookies.find((c) => c.name === sessionCookieName);
  if (cookie === undefined) throw new Error(`login failed for ${email}`);
  return cookie.value;
};

const call = (
  app: FastifyInstance,
  token: string | undefined,
  method: "GET" | "POST" | "PATCH",
  url: string,
  payload?: object,
) =>
  app.inject({
    method,
    url,
    headers: { origin: appOrigin },
    ...(token === undefined ? {} : { cookies: { [sessionCookieName]: token } }),
    ...(payload === undefined ? {} : { payload }),
  });

beforeAll(async () => {
  await applyIndexes(db);
  admin = await createUser("ada@parlot.test", "admin");
  learner = await createUser("lea@parlot.test");
});

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

afterAll(async () => {
  await db.dropDatabase();
  await closeClients();
});

describe("admin routes: access", () => {
  const routes = () =>
    [
      ["GET", adminUsersPath, undefined],
      [
        "POST",
        adminUsersPath,
        {
          email: "new@parlot.test",
          displayName: "New",
          role: "learner",
          password: "twelve-chars",
        },
      ],
      [
        "PATCH",
        adminUserPath(learner._id.toHexString()),
        { status: "disabled" },
      ],
    ] as const;

  it("rejects every route without a session", async () => {
    const app = makeApp();
    for (const [method, url, payload] of routes()) {
      const response = await call(app, undefined, method, url, payload);
      expect(response.statusCode, `${method} ${url}`).toBe(401);
    }
  });

  it("forbids learners on every route and changes nothing", async () => {
    const app = makeApp();
    const token = await sessionFor(app, learner.email);
    for (const [method, url, payload] of routes()) {
      const response = await call(app, token, method, url, payload);
      expect(response.statusCode, `${method} ${url}`).toBe(403);
      expect(apiErrorSchema.parse(response.json()).code).toBe("forbidden");
    }
    expect(await users.findByEmail("new@parlot.test")).toBeNull();
    expect((await users.findById(learner._id))?.status).toBe("active");
  });
});

describe(`GET ${adminUsersPath}`, () => {
  it("lists every user with account fields only, sorted by email", async () => {
    const app = makeApp();
    const response = await call(
      app,
      await sessionFor(app, admin.email),
      "GET",
      adminUsersPath,
    );

    expect(response.statusCode).toBe(200);
    const body = userListResponseSchema.parse(response.json());
    const emails = body.users.map((u) => u.email);
    expect(emails).toStrictEqual([...emails].sort());
    expect(emails).toEqual(
      expect.arrayContaining(["ada@parlot.test", "lea@parlot.test"]),
    );
    const raw = response.json<{ users: Record<string, unknown>[] }>();
    for (const user of raw.users)
      expect(Object.keys(user).sort()).toStrictEqual(summaryKeys);
    for (const leak of ["passwordHash", "argon2", "tokenVersion", "_id"])
      expect(response.body).not.toContain(leak);
  });
});

describe(`POST ${adminUsersPath}`, () => {
  const create = {
    email: "Created@Parlot.test",
    displayName: "Created Learner",
    role: "learner",
    password: "a-strong-password",
  };

  it("creates an active learner who can then log in", async () => {
    const app = makeApp();
    const token = await sessionFor(app, admin.email);
    const response = await call(app, token, "POST", adminUsersPath, create);

    expect(response.statusCode).toBe(201);
    const summary = userSummarySchema.parse(response.json());
    expect(summary).toMatchObject({
      email: "created@parlot.test",
      displayName: "Created Learner",
      role: "learner",
      status: "active",
      sharedKeyEnabled: false,
    });
    expect(Object.keys(response.json<object>()).sort()).toStrictEqual(
      summaryKeys,
    );

    const stored = await users.findByEmail("created@parlot.test");
    expect(stored?.passwordHash.startsWith("$argon2id$")).toBe(true);
    if (stored === null) return;
    expect(await verifyPassword(stored.passwordHash, create.password)).toBe(
      true,
    );

    const login = await app.inject({
      method: "POST",
      url: loginPath,
      headers: { origin: appOrigin },
      payload: { email: "created@parlot.test", password: create.password },
    });
    expect(login.statusCode).toBe(200);
  });

  it("returns conflict for a duplicate email, ignoring case", async () => {
    const app = makeApp();
    const response = await call(
      app,
      await sessionFor(app, admin.email),
      "POST",
      adminUsersPath,
      { ...create, email: "LEA@parlot.test" },
    );
    expect(response.statusCode).toBe(409);
    expect(apiErrorSchema.parse(response.json()).code).toBe("conflict");
  });

  it.each([
    ["an 11-character password", { password: "x".repeat(11) }],
    ["an unknown role", { role: "owner" }],
    ["an invalid email", { email: "nope" }],
  ])("rejects %s", async (_name, change) => {
    const app = makeApp();
    const response = await call(
      app,
      await sessionFor(app, admin.email),
      "POST",
      adminUsersPath,
      { ...create, email: "rejected@parlot.test", ...change },
    );
    expect(response.statusCode).toBe(400);
    expect(await users.findByEmail("rejected@parlot.test")).toBeNull();
  });
});

describe(`PATCH ${adminUsersPath}/:id`, () => {
  it.each([
    ["disabling", { status: "disabled" }],
    ["promoting", { role: "admin" }],
  ])(
    "%s a user bumps the token version and ends their session",
    async (_name, change) => {
      const target = await createUser(
        `target-${new ObjectId().toHexString()}@parlot.test`,
      );
      const app = makeApp();
      const adminToken = await sessionFor(app, admin.email);
      const targetToken = await sessionFor(app, target.email);
      expect((await call(app, targetToken, "GET", mePath)).statusCode).toBe(
        200,
      );

      const response = await call(
        app,
        adminToken,
        "PATCH",
        adminUserPath(target._id.toHexString()),
        change,
      );

      expect(response.statusCode).toBe(200);
      expect(userSummarySchema.parse(response.json())).toMatchObject(change);
      expect((await users.findById(target._id))?.tokenVersion).toBe(1);
      expect((await call(app, targetToken, "GET", mePath)).statusCode).toBe(
        401,
      );
    },
  );

  it("toggles the shared key without ending the user's session", async () => {
    const target = await createUser("sharedkey@parlot.test");
    const app = makeApp();
    const targetToken = await sessionFor(app, target.email);

    const response = await call(
      app,
      await sessionFor(app, admin.email),
      "PATCH",
      adminUserPath(target._id.toHexString()),
      { sharedKeyEnabled: true },
    );

    expect(response.statusCode).toBe(200);
    expect(userSummarySchema.parse(response.json()).sharedKeyEnabled).toBe(
      true,
    );
    expect((await users.findById(target._id))?.tokenVersion).toBe(0);
    expect((await call(app, targetToken, "GET", mePath)).statusCode).toBe(200);
  });

  it.each([
    ["disable themselves", { status: "disabled" }],
    ["demote themselves", { role: "learner" }],
  ])("refuses to let an admin %s", async (_name, change) => {
    const app = makeApp();
    const token = await sessionFor(app, admin.email);
    const response = await call(
      app,
      token,
      "PATCH",
      adminUserPath(admin._id.toHexString()),
      change,
    );

    expect(response.statusCode).toBe(403);
    expect(apiErrorSchema.parse(response.json()).code).toBe("forbidden");
    expect(await users.findById(admin._id)).toMatchObject({
      status: "active",
      role: "admin",
      tokenVersion: 0,
    });
    expect((await call(app, token, "GET", mePath)).statusCode).toBe(200);
  });

  it("lets an admin toggle their own shared key", async () => {
    const app = makeApp();
    const response = await call(
      app,
      await sessionFor(app, admin.email),
      "PATCH",
      adminUserPath(admin._id.toHexString()),
      { sharedKeyEnabled: true },
    );
    expect(response.statusCode).toBe(200);
  });

  it("returns not_found for an unknown user", async () => {
    const app = makeApp();
    const response = await call(
      app,
      await sessionFor(app, admin.email),
      "PATCH",
      adminUserPath(new ObjectId().toHexString()),
      { status: "disabled" },
    );
    expect(response.statusCode).toBe(404);
    expect(apiErrorSchema.parse(response.json()).code).toBe("not_found");
  });

  it.each([
    ["an invalid id", "not-an-id", { status: "disabled" }],
    ["an empty update", null, {}],
    ["an unknown status", null, { status: "suspended" }],
  ])("rejects %s", async (_name, id, payload) => {
    const app = makeApp();
    const response = await call(
      app,
      await sessionFor(app, admin.email),
      "PATCH",
      adminUserPath(id ?? learner._id.toHexString()),
      payload,
    );
    expect(response.statusCode).toBe(400);
  });
});
