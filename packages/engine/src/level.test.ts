import { describe, expect, it } from "vitest";
import { baselineRankForLevel, cefrLevels, pathForLevel } from "./level.ts";

describe("baselineRankForLevel", () => {
  it("uses the upper bound of the band below the level", () => {
    expect(baselineRankForLevel("A1")).toBe(0);
    expect(baselineRankForLevel("A2")).toBe(1_000);
    expect(baselineRankForLevel("B1")).toBe(2_000);
    expect(baselineRankForLevel("B2")).toBe(4_000);
    expect(baselineRankForLevel("C1")).toBe(8_000);
  });

  it("increases with the level", () => {
    const ranks = cefrLevels.map(baselineRankForLevel);
    expect([...ranks].sort((a, b) => a - b)).toStrictEqual(ranks);
  });
});

describe("pathForLevel", () => {
  it("puts A1 and A2 on the beginner path and the rest on the reader path", () => {
    expect(pathForLevel("A1")).toBe("beginner");
    expect(pathForLevel("A2")).toBe("beginner");
    expect(pathForLevel("B1")).toBe("reader");
    expect(pathForLevel("B2")).toBe("reader");
    expect(pathForLevel("C1")).toBe("reader");
  });
});
