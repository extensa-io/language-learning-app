import { describe, expect, it } from "vitest";
import {
  lemmatizerHealthPath,
  lemmatizerHealthResponseSchema,
} from "./lemmatizer.ts";

describe("lemmatizerHealthResponseSchema", () => {
  it("accepts the ok body", () => {
    expect(
      lemmatizerHealthResponseSchema.parse({ status: "ok" }),
    ).toStrictEqual({ status: "ok" });
  });

  it.each([{ status: "down" }, { detail: "Unauthorized" }, {}, "ok", null])(
    "rejects %j",
    (input) => {
      expect(lemmatizerHealthResponseSchema.safeParse(input).success).toBe(
        false,
      );
    },
  );

  it("exposes the route path", () => {
    expect(lemmatizerHealthPath).toBe("/api/lemmatize/health");
  });
});
