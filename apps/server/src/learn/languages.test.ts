import { fastify } from "fastify";
import { ObjectId } from "mongodb";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  apiErrorSchema,
  languageListResponseSchema,
  languagesPath,
  sessionCookieName,
} from "@parlot/contracts";
import {
  createEnrollmentsRepository,
  createLanguagesRepository,
  type UserDocument,
} from "@parlot/db";
import { toErrorReply } from "../errors.ts";
import { createLearnTestContext } from "../lib/learn-test-context.ts";
import {
  learnContextOf,
  notEnrolledMessage,
  requireEnrollment,
} from "./routes.ts";

const ctx = createLearnTestContext("learn_languages");

beforeAll(ctx.setUp);
afterEach(ctx.closeApps);
afterAll(ctx.tearDown);

describe(`GET ${languagesPath}`, () => {
  it("lists enabled languages only", async () => {
    await ctx.createUser("languages@parlot.test");
    const app = ctx.makeApp();
    const token = await ctx.sessionCookie(app, "languages@parlot.test");
    const response = await app.inject({
      method: "GET",
      url: languagesPath,
      cookies: { [sessionCookieName]: token },
    });
    expect(response.statusCode).toBe(200);
    expect(languageListResponseSchema.parse(response.json())).toStrictEqual({
      languages: [
        { code: "de-DE", name: "German", nativeName: "Deutsch" },
        { code: "pt-PT", name: "Portuguese", nativeName: "Português" },
        { code: "es-ES", name: "Spanish", nativeName: "Español" },
      ],
    });
  });

  it("requires a session", async () => {
    const response = await ctx.makeApp().inject({
      method: "GET",
      url: languagesPath,
    });
    expect(response.statusCode).toBe(401);
    expect(apiErrorSchema.parse(response.json()).code).toBe("unauthenticated");
  });
});

/** A minimal app with the enrollment check in front of a probe route. */
const probeApp = (user: UserDocument) => {
  const app = fastify();
  app.decorateRequest("session", null);
  app.decorateRequest("learn", null);
  app.addHook("preHandler", async (request) => {
    request.session = { user };
    await Promise.resolve();
  });
  app.addHook(
    "preHandler",
    requireEnrollment(
      createLanguagesRepository(ctx.db),
      createEnrollmentsRepository(ctx.db),
    ),
  );
  app.setErrorHandler(async (error, _request, reply) => {
    const { status, body } = toErrorReply(error);
    return reply.status(status).send(body);
  });
  app.get("/api/learn/:lang/probe", (request, reply) => {
    const { enrollment, language } = learnContextOf(request);
    void reply.send({ language: language._id, level: enrollment.level });
  });
  app.get("/api/enrollments-probe", (_request, reply) => {
    void reply.send({ ok: true });
  });
  return app;
};

describe("enrollment check on /api/learn/:lang/*", () => {
  it("attaches the enrollment for an enrolled language", async () => {
    const user = await ctx.createUser("enrolled@parlot.test");
    await ctx.enroll(user);
    const response = await probeApp(user).inject({
      method: "GET",
      url: "/api/learn/es-ES/probe",
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toStrictEqual({ language: "es-ES", level: "B1" });
  });

  it.each([
    ["not enrolled", "es-ES"],
    ["disabled", "fr-FR"],
    ["unknown", "xx-XX"],
  ])("returns the same 404 for a %s language", async (_name, lang) => {
    const user = await ctx.createUser(`not-${lang}@parlot.test`);
    const response = await probeApp(user).inject({
      method: "GET",
      url: `/api/learn/${lang}/probe`,
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toStrictEqual({
      code: "not_found",
      message: notEnrolledMessage,
    });
  });

  it("rejects a malformed language code", async () => {
    const user = await ctx.createUser("malformed@parlot.test");
    const response = await probeApp(user).inject({
      method: "GET",
      url: "/api/learn/spanish/probe",
    });
    expect(response.statusCode).toBe(400);
    expect(apiErrorSchema.parse(response.json()).code).toBe("validation_error");
  });

  it("never uses another user's enrollment", async () => {
    const lea = await ctx.createUser("lea-enrolled@parlot.test");
    await ctx.enroll(lea);
    const bruno = await ctx.createUser("bruno-not-enrolled@parlot.test");
    const response = await probeApp(bruno).inject({
      method: "GET",
      url: "/api/learn/es-ES/probe",
    });
    expect(response.statusCode).toBe(404);
  });

  it("leaves routes outside /api/learn/:lang/ alone", async () => {
    const user = {
      ...(await ctx.createUser("outside@parlot.test")),
      _id: new ObjectId(),
    };
    const response = await probeApp(user).inject({
      method: "GET",
      url: "/api/enrollments-probe",
    });
    expect(response.statusCode).toBe(200);
  });
});
