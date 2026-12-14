import { describe, expect, it } from "vitest";
import { healthPath, healthResponseSchema } from "./health.ts";

describe("healthResponseSchema", () => {
  it.each(["ok", "down"] as const)("accepts db %s", (db) => {
    const body = { status: "ok", version: "9e5064f", db };
    expect(healthResponseSchema.parse(body)).toStrictEqual(body);
  });

  it("strips fields outside the contract", () => {
    const parsed = healthResponseSchema.parse({
      status: "ok",
      version: "0.0.0",
      db: "down",
      error: "connect ECONNREFUSED 10.0.0.5:27017",
    });
    expect(parsed).toStrictEqual({
      status: "ok",
      version: "0.0.0",
      db: "down",
    });
  });

  it.each([
    { status: "degraded", version: "9e5064f", db: "ok" },
    { status: "ok", version: "", db: "ok" },
    { status: "ok", version: 1, db: "ok" },
    { status: "ok", version: "9e5064f", db: "maybe" },
    { status: "ok", db: "ok" },
    { version: "9e5064f", db: "ok" },
    { status: "ok", version: "9e5064f" },
    [],
    "ok",
    null,
  ])("rejects %j", (input) => {
    expect(healthResponseSchema.safeParse(input).success).toBe(false);
  });

  it("exposes the route path", () => {
    expect(healthPath).toBe("/api/health");
  });
});
