import { describe, expect, it } from "vitest";
import { safeReturnPath } from "./return-path";

describe("safeReturnPath", () => {
  it.each([
    ["/", "/"],
    ["/library", "/library"],
    ["/library?tab=feeds#top", "/library?tab=feeds#top"],
  ])("keeps the in-app path %s", (input, expected) => {
    expect(safeReturnPath(input)).toBe(expected);
  });

  it.each([
    "https://evil.example/steal",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "library",
    "/login",
    "/ok\nHost: evil",
    "",
    undefined,
    42,
  ])("falls back to the landing route for %j", (input) => {
    expect(safeReturnPath(input)).toBe("/");
  });
});
