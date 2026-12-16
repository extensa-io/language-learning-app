import { describe, expect, it } from "vitest";
import { verdictRatings, verdictToRating, verdicts } from "./verdict.ts";

describe("verdictToRating", () => {
  it("maps correct to good, minor_error to hard and wrong to again", () => {
    expect(verdictToRating("correct")).toBe("good");
    expect(verdictToRating("minor_error")).toBe("hard");
    expect(verdictToRating("wrong")).toBe("again");
  });

  it("covers every verdict and never yields easy", () => {
    expect(Object.keys(verdictRatings).sort()).toStrictEqual(
      [...verdicts].sort(),
    );
    for (const verdict of verdicts) {
      expect(verdictToRating(verdict)).not.toBe("easy");
    }
  });
});
