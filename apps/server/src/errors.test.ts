import { afterAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  apiErrorSchema,
  errorCodeSchema,
  errorHttpStatus,
  internalErrorMessage,
} from "@parlot/contracts";
import { closeClients, getClient, testDatabaseUri } from "@parlot/db";
import { buildApp } from "./app.ts";
import {
  AppError,
  invalidRequestMessage,
  notFoundMessage,
  toErrorReply,
} from "./errors.ts";
import { captureLogs } from "./test-support.ts";

afterAll(async () => {
  await closeClients();
});

describe("toErrorReply", () => {
  it.each(errorCodeSchema.options)(
    "maps AppError %s to its contract status and safe message",
    (code) => {
      const error = new AppError(code, "Safe message.", {
        cause: new Error("internal detail"),
      });
      expect(toErrorReply(error)).toStrictEqual({
        status: errorHttpStatus[code],
        body: { code, message: "Safe message." },
      });
    },
  );

  it("maps framework 404s to not_found", () => {
    expect(toErrorReply({ statusCode: 404 })).toStrictEqual({
      status: 404,
      body: { code: "not_found", message: notFoundMessage },
    });
  });

  it.each([400, 413, 415])(
    "maps framework %i errors to validation_error",
    (statusCode) => {
      expect(
        toErrorReply(
          Object.assign(new Error("raw parser detail"), { statusCode }),
        ),
      ).toStrictEqual({
        status: 400,
        body: { code: "validation_error", message: invalidRequestMessage },
      });
    },
  );

  it.each([
    new Error("connect ECONNREFUSED 10.0.0.5:27017"),
    Object.assign(new Error("upstream"), { statusCode: 503 }),
    "a string",
    null,
  ])("maps anything else to internal_error (%#)", (error) => {
    expect(toErrorReply(error)).toStrictEqual({
      status: 500,
      body: { code: "internal_error", message: internalErrorMessage },
    });
  });
});

describe("error handler", () => {
  const withRoutes = (logs = captureLogs()): FastifyInstance => {
    const app = buildApp({
      db: getClient(testDatabaseUri()).db("unused"),
      version: "0.0.0",
      logLevel: "error",
      logDestination: logs,
    });
    app.get("/test/app-error", () => {
      throw new AppError("forbidden", "You cannot do that.", {
        cause: new Error("policy table row 42"),
      });
    });
    app.get("/test/crash", () => {
      throw new Error("connect ECONNREFUSED 10.0.0.5:27017");
    });
    app.post(
      "/test/validated",
      {
        schema: {
          body: {
            type: "object",
            required: ["name"],
            properties: { name: { type: "string" } },
          },
        },
      },
      () => ({ ok: true }),
    );
    return app;
  };

  it("returns AppError code and message only", async () => {
    const app = withRoutes();
    const response = await app.inject({ url: "/test/app-error" });
    await app.close();
    expect(response.statusCode).toBe(403);
    expect(response.json()).toStrictEqual({
      code: "forbidden",
      message: "You cannot do that.",
    });
    expect(response.body).not.toContain("policy table");
  });

  it("hides unexpected errors behind internal_error and logs the cause", async () => {
    const logs = captureLogs();
    const app = withRoutes(logs);
    const response = await app.inject({ url: "/test/crash" });
    await app.close();
    expect(response.statusCode).toBe(500);
    expect(response.json()).toStrictEqual({
      code: "internal_error",
      message: internalErrorMessage,
    });
    expect(response.body).not.toContain("ECONNREFUSED");
    expect(logs.text()).toContain("ECONNREFUSED");
  });

  it("returns validation_error for invalid bodies and malformed JSON", async () => {
    const app = withRoutes();
    const invalid = await app.inject({
      method: "POST",
      url: "/test/validated",
      payload: { other: 1 },
    });
    const malformed = await app.inject({
      method: "POST",
      url: "/test/validated",
      headers: { "content-type": "application/json" },
      payload: "{not json",
    });
    await app.close();
    for (const response of [invalid, malformed]) {
      expect(response.statusCode).toBe(400);
      expect(response.json()).toStrictEqual({
        code: "validation_error",
        message: invalidRequestMessage,
      });
    }
  });

  it("returns not_found for unknown routes", async () => {
    const app = withRoutes();
    const response = await app.inject({ url: "/api/nope" });
    await app.close();
    expect(response.statusCode).toBe(404);
    expect(apiErrorSchema.parse(response.json())).toStrictEqual({
      code: "not_found",
      message: notFoundMessage,
    });
  });
});
