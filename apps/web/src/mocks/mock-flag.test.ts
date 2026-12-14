import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/app-error";
import { shouldStartMocks } from "./mock-flag";

describe("shouldStartMocks", () => {
  it.each([
    [true, "true", true],
    [true, "false", false],
    [true, undefined, false],
    [false, "true", false],
    [false, "false", false],
    [false, undefined, false],
  ])("DEV=%s VITE_USE_MOCKS=%s -> %s", (DEV, VITE_USE_MOCKS, expected) => {
    expect(shouldStartMocks({ DEV, VITE_USE_MOCKS })).toBe(expected);
  });

  it.each(["1", "yes", "TRUE", ""])("rejects VITE_USE_MOCKS=%j", (value) => {
    expect(() =>
      shouldStartMocks({ DEV: true, VITE_USE_MOCKS: value }),
    ).toThrow(AppError);
  });
});
