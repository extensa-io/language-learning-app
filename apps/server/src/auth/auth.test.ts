import type { FastifyInstance } from "fastify";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  apiErrorSchema,
  loginPath,
  logoutPath,
  mePath,
  meResponseSchema,
  sessionCookieName,
} from "@parlot/contracts";
import {
  applyIndexes,
  closeClients,
  createUsersRepository,
  getClient,
  testDatabaseUri,
  uniqueTestDatabaseName,
  usersCollection,
} from "@parlot/db";
import { buildApp } from "../app.ts";
import { hashPassword } from "./password.ts";
import { signSessionToken } from "./token.ts";

const appOrigin = "http://localhost:5173";
const sessionSecret = "test-session-secret-0123456789abcdef";
const db = getClient(testDatabaseUri()).db(uniqueTestDatabaseName("auth"));
const users = createUsersRepository(db);

const password = "correct horse battery";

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

let lea: Awaited<ReturnType<typeof createUser>>;
let bruno: Awaited<ReturnType<typeof createUser>>;
let ada: Awaited<ReturnType<typeof createUser>>;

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

const login = (app: FastifyInstance, email: string, pw = password) =>
  app.inject({
    method: "POST",
    url: loginPath,
    headers: { origin: appOrigin },
    payload: { email, password: pw },
  });

const sessionCookie = async (app: FastifyInstance, email: string) => {
  const response = await login(app, email);
  const cookie = response.cookies.find((c) => c.name === sessionCookieName);
  if (cookie === undefined) throw new Error(`no session cookie for ${email}`);
  return cookie.value;
};

const getMe = (app: FastifyInstance, token: string) =>
  app.inject({
    method: "GET",
    url: mePath,
    cookies: { [sessionCookieName]: token },
  });

beforeAll(async () => {
  await applyIndexes(db);
  lea = await createUser("lea@parlot.test");
  bruno = await createUser("bruno@parlot.test");
  ada = await createUser("ada@parlot.test", "admin");
});

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

afterAll(async () => {
  await db.dropDatabase();
  await closeClients();
});

describe(`POST ${loginPath}`, () => {
  it("returns the user and sets a hardened 7-day session cookie", async () => {
    const response = await login(makeApp(), "Lea@Parlot.test");

    expect(response.statusCode).toBe(200);
    expect(meResponseSchema.parse(response.json())).toStrictEqual({
      user: {
        id: lea._id.toHexString(),
        email: "lea@parlot.test",
        displayName: "lea",
        role: "learner",
      },
      ai: { source: "none" },
    });
    const cookie = response.cookies.find((c) => c.name === sessionCookieName);
    expect(cookie).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
  });

  it("answers a wrong password, an unknown email and a disabled account identically", async () => {
    const disabled = await createUser("disabled@parlot.test");
    await db
      .collection(usersCollection)
      .updateOne({ _id: disabled._id }, { $set: { status: "disabled" } });
    const app = makeApp();

    const bodies = [];
    for (const [email, pw] of [
      ["lea@parlot.test", "wrong password!"],
      ["nobody@parlot.test", password],
      ["disabled@parlot.test", password],
    ] as const) {
      const response = await login(app, email, pw);
      expect(response.statusCode).toBe(401);
      expect(response.cookies).toStrictEqual([]);
      bodies.push(response.json());
    }
    expect(apiErrorSchema.parse(bodies[0])).toStrictEqual({
      code: "unauthenticated",
      message: "Email or password is incorrect.",
    });
    expect(bodies[1]).toStrictEqual(bodies[0]);
    expect(bodies[2]).toStrictEqual(bodies[0]);
  });

  it("rejects an invalid body with validation_error", async () => {
    const response = await makeApp().inject({
      method: "POST",
      url: loginPath,
      headers: { origin: appOrigin },
      payload: { email: "not-an-email", password: "" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: "validation_error" });
  });

  it("rate limits the sixth attempt per email and IP within a minute", async () => {
    const app = makeApp();
    for (let attempt = 1; attempt <= 5; attempt++) {
      const response = await login(app, "bruno@parlot.test", "wrong password!");
      expect(response.statusCode).toBe(401);
    }
    const sixth = await login(app, "bruno@parlot.test");
    expect(sixth.statusCode).toBe(429);
    expect(apiErrorSchema.parse(sixth.json()).code).toBe("rate_limited");

    // Another email from the same IP has its own budget.
    expect((await login(app, "lea@parlot.test")).statusCode).toBe(200);
  });
});

describe("Origin check", () => {
  it.each([
    ["a cross-origin POST", { origin: "https://evil.example" }],
    ["a POST without an Origin", {}],
  ])("rejects %s with forbidden", async (_name, headers) => {
    const response = await makeApp().inject({
      method: "POST",
      url: loginPath,
      headers,
      payload: { email: "lea@parlot.test", password },
    });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ code: "forbidden" });
    expect(response.cookies).toStrictEqual([]);
  });

  it("allows GET requests without an Origin", async () => {
    const app = makeApp();
    const token = await sessionCookie(app, "lea@parlot.test");
    expect((await getMe(app, token)).statusCode).toBe(200);
  });
});

describe(`GET ${mePath}`, () => {
  it("requires a session", async () => {
    const response = await makeApp().inject({ method: "GET", url: mePath });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ code: "unauthenticated" });
  });

  it("returns only the caller's own account to each of two users", async () => {
    const app = makeApp();
    const leaMe = await getMe(app, await sessionCookie(app, "lea@parlot.test"));
    const brunoMe = await getMe(
      app,
      await sessionCookie(app, "bruno@parlot.test"),
    );

    expect(meResponseSchema.parse(leaMe.json()).user.id).toBe(
      lea._id.toHexString(),
    );
    expect(meResponseSchema.parse(brunoMe.json()).user.id).toBe(
      bruno._id.toHexString(),
    );
    expect(leaMe.body).not.toContain("bruno");
    expect(brunoMe.body).not.toContain("lea@");
  });

  it("uses the injected AI source resolver", async () => {
    const app = buildApp({
      db,
      version: "test",
      logLevel: "silent",
      accounts: {
        sessionSecret,
        appOrigin,
        resolveAiSource: () => Promise.resolve("shared"),
      },
    });
    apps.push(app);
    const response = await getMe(
      app,
      await sessionCookie(app, "lea@parlot.test"),
    );
    expect(meResponseSchema.parse(response.json()).ai.source).toBe("shared");
  });

  it.each([
    ["a forged cookie", () => Promise.resolve("not-a-jwt")],
    [
      "a token signed with the wrong secret",
      () =>
        signSessionToken(
          { userId: lea._id.toHexString(), role: "learner", tokenVersion: 0 },
          "some-other-secret-0123456789abcdef",
        ),
    ],
    [
      "an expired token",
      () =>
        signSessionToken(
          { userId: lea._id.toHexString(), role: "learner", tokenVersion: 0 },
          sessionSecret,
          new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
        ),
    ],
    [
      "a token claiming the admin role for a learner",
      () =>
        signSessionToken(
          { userId: lea._id.toHexString(), role: "admin", tokenVersion: 0 },
          sessionSecret,
        ),
    ],
  ])("rejects %s", async (_name, token) => {
    const response = await getMe(makeApp(), await token());
    expect(response.statusCode).toBe(401);
  });
});

describe("session revocation", () => {
  it.each([
    ["disabling the user", { status: "disabled" }],
    ["changing the role", { role: "admin" }],
  ])(
    "%s with a token version bump ends existing sessions",
    async (_name, change) => {
      const user = await createUser(`revoke-${String(Date.now())}@parlot.test`);
      const app = makeApp();
      const token = await sessionCookie(app, user.email);
      expect((await getMe(app, token)).statusCode).toBe(200);

      await db
        .collection(usersCollection)
        .updateOne(
          { _id: user._id },
          { $set: change, $inc: { tokenVersion: 1 } },
        );

      expect((await getMe(app, token)).statusCode).toBe(401);
    },
  );
});

describe(`PATCH ${mePath}`, () => {
  it("updates the display name and ignores a role in the body", async () => {
    const user = await createUser("patch@parlot.test");
    const app = makeApp();
    const token = await sessionCookie(app, user.email);

    const response = await app.inject({
      method: "PATCH",
      url: mePath,
      headers: { origin: appOrigin },
      cookies: { [sessionCookieName]: token },
      payload: { displayName: "  Patched  ", role: "admin" },
    });

    expect(response.statusCode).toBe(200);
    expect(meResponseSchema.parse(response.json()).user).toMatchObject({
      displayName: "Patched",
      role: "learner",
    });
    expect((await users.findById(user._id))?.role).toBe("learner");
    expect((await getMe(app, token)).statusCode).toBe(200);
  });

  it("rejects an invalid display name", async () => {
    const app = makeApp();
    const response = await app.inject({
      method: "PATCH",
      url: mePath,
      headers: { origin: appOrigin },
      cookies: {
        [sessionCookieName]: await sessionCookie(app, "lea@parlot.test"),
      },
      payload: { displayName: "   " },
    });
    expect(response.statusCode).toBe(400);
  });
});

describe(`POST ${logoutPath}`, () => {
  it.each([
    [
      "a valid session",
      async (app: FastifyInstance) => sessionCookie(app, "lea@parlot.test"),
    ],
    ["a stale cookie", () => Promise.resolve("expired-or-garbage")],
    ["no cookie", () => Promise.resolve(undefined)],
  ])("returns 204 and clears the cookie with %s", async (_name, token) => {
    const app = makeApp();
    const value = await token(app);
    const response = await app.inject({
      method: "POST",
      url: logoutPath,
      headers: { origin: appOrigin },
      ...(value === undefined
        ? {}
        : { cookies: { [sessionCookieName]: value } }),
    });
    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    const cleared = response.cookies.find((c) => c.name === sessionCookieName);
    expect(cleared?.value).toBe("");
    expect(cleared?.expires?.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it("still requires the app's Origin", async () => {
    const response = await makeApp().inject({
      method: "POST",
      url: logoutPath,
      headers: { origin: "https://evil.example" },
    });
    expect(response.statusCode).toBe(403);
  });
});

describe("admin plugin", () => {
  // An unknown admin path: the guards run before the plugin's 404.
  const adminUrl = "/api/admin/unknown";

  it("rejects requests without a session", async () => {
    const response = await makeApp().inject({ method: "GET", url: adminUrl });
    expect(response.statusCode).toBe(401);
  });

  it("forbids learners", async () => {
    const app = makeApp();
    const response = await app.inject({
      method: "GET",
      url: adminUrl,
      cookies: {
        [sessionCookieName]: await sessionCookie(app, "lea@parlot.test"),
      },
    });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ code: "forbidden" });
  });

  it("lets admins through to the plugin's 404 for unknown paths", async () => {
    const app = makeApp();
    const response = await app.inject({
      method: "GET",
      url: adminUrl,
      cookies: { [sessionCookieName]: await sessionCookie(app, ada.email) },
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: "not_found" });
  });
});
