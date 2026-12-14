import { describe, expect, it } from "vitest";
import {
  mockConditionSchema,
  mockSelectorSchema,
  readMockCondition,
} from "./mock-condition";

describe("mock selector", () => {
  it.each([
    [null, { kind: "default" }],
    ["", { kind: "default" }],
    ["network", { kind: "network" }],
    ["http:400", { kind: "http", status: 400 }],
    ["http:503", { kind: "http", status: 503 }],
    ["db-down", { kind: "named", name: "db-down" }],
  ])("parses %j", (value, condition) => {
    expect(mockSelectorSchema.parse(value)).toEqual(condition);
  });

  it.each(["http:399", "http:600", "http:abc", "http:", "http:5.5"])(
    "falls back to a named condition for %j",
    (value) => {
      expect(mockSelectorSchema.parse(value)).toEqual({
        kind: "named",
        name: value,
      });
    },
  );

  it("rejects values that are not a string or null", () => {
    expect(mockSelectorSchema.safeParse(503).success).toBe(false);
    expect(mockSelectorSchema.safeParse(undefined).success).toBe(false);
  });

  it("produces only valid conditions", () => {
    for (const value of [null, "network", "http:503", "x"]) {
      expect(
        mockConditionSchema.safeParse(mockSelectorSchema.parse(value)).success,
      ).toBe(true);
    }
  });

  it("rejects invalid conditions", () => {
    expect(
      mockConditionSchema.safeParse({ kind: "http", status: 200 }).success,
    ).toBe(false);
    expect(
      mockConditionSchema.safeParse({ kind: "named", name: "" }).success,
    ).toBe(false);
    expect(mockConditionSchema.safeParse({ kind: "other" }).success).toBe(
      false,
    );
  });

  it("prefers the request URL", () => {
    expect(
      readMockCondition(
        new Request("http://localhost/api/health?mock=network"),
      ),
    ).toEqual({ kind: "network" });
  });
});
