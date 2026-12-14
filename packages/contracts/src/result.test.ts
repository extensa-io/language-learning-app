import { describe, expect, it } from "vitest";
import { z } from "zod";
import { apiErrorSchema } from "./errors.ts";
import { err, ok, resultSchema } from "./result.ts";

const numberResult = resultSchema(z.number(), apiErrorSchema);

describe("ok and err", () => {
  it("build the two Result variants", () => {
    expect(ok(1)).toStrictEqual({ ok: true, value: 1 });
    expect(err("nope")).toStrictEqual({ ok: false, error: "nope" });
  });
});

describe("resultSchema", () => {
  it("accepts a success with a valid value", () => {
    expect(numberResult.parse({ ok: true, value: 3 })).toStrictEqual({
      ok: true,
      value: 3,
    });
  });

  it("accepts a failure with a valid error", () => {
    const failure = {
      ok: false,
      error: { code: "conflict", message: "Already exists." },
    };
    expect(numberResult.parse(failure)).toStrictEqual(failure);
  });

  it.each([
    { ok: true, value: "3" },
    { ok: true, error: { code: "conflict", message: "Already exists." } },
    { ok: false, value: 3 },
    { ok: false, error: { code: "teapot", message: "Unknown." } },
    { ok: "true", value: 3 },
    { value: 3 },
    null,
  ])("rejects %j", (input) => {
    expect(numberResult.safeParse(input).success).toBe(false);
  });
});
