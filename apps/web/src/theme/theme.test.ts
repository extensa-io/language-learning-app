import { describe, expect, it } from "vitest";
import indexHtml from "../../index.html?raw";
import { installMatchMedia, viewports } from "@/test/match-media";
import {
  readThemePreference,
  resolveTheme,
  THEME_STORAGE_KEY,
  writeThemePreference,
} from "./theme";

function runPrePaintScript(): void {
  const match = /<script id="theme-init">([\s\S]*?)<\/script>/.exec(indexHtml);
  const source = match?.[1];
  if (source === undefined) throw new Error("theme-init script not found");
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- executes the static index.html script under test
  const run = new Function(source) as () => void;
  run();
}

describe("theme preference", () => {
  it("accepts stored system, light and dark", () => {
    for (const value of ["system", "light", "dark"] as const) {
      writeThemePreference(window.localStorage, value);
      expect(readThemePreference(window.localStorage)).toBe(value);
    }
  });

  it("falls back to system for missing, invalid or unreadable storage", () => {
    expect(readThemePreference(window.localStorage)).toBe("system");
    window.localStorage.setItem(THEME_STORAGE_KEY, "sepia");
    expect(readThemePreference(window.localStorage)).toBe("system");
    const throwing = {
      getItem: () => {
        throw new Error("denied");
      },
    };
    expect(readThemePreference(throwing)).toBe("system");
  });

  it("resolves system against the OS scheme", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("pre-paint theme script in index.html", () => {
  it("uses the same storage key as the app", () => {
    expect(indexHtml).toContain(`"${THEME_STORAGE_KEY}"`);
  });

  it("applies a stored dark preference before the app loads", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    runPrePaintScript();
    expect(document.documentElement).toHaveClass("dark");
  });

  it("follows the OS scheme for system and ignores invalid values", () => {
    installMatchMedia({ width: viewports.phone, prefersDark: true });
    window.localStorage.setItem(THEME_STORAGE_KEY, "sepia");
    runPrePaintScript();
    expect(document.documentElement).toHaveClass("dark");

    window.localStorage.setItem(THEME_STORAGE_KEY, "light");
    runPrePaintScript();
    expect(document.documentElement).not.toHaveClass("dark");
  });
});
