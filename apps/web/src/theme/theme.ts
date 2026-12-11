import { z } from "zod";

export const themePreferenceSchema = z.enum(["system", "light", "dark"]);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;
export type ResolvedTheme = Exclude<ThemePreference, "system">;

/** localStorage key; the pre-paint script in index.html reads the same key. */
export const THEME_STORAGE_KEY = "parlot.theme";
export const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/** Reads the stored preference; missing, invalid or unreadable values fall back to system. */
export function readThemePreference(
  storage: Pick<Storage, "getItem">,
): ThemePreference {
  try {
    const parsed = themePreferenceSchema.safeParse(
      storage.getItem(THEME_STORAGE_KEY),
    );
    return parsed.success ? parsed.data : "system";
  } catch {
    return "system";
  }
}

export function writeThemePreference(
  storage: Pick<Storage, "setItem">,
  preference: ThemePreference,
): void {
  try {
    storage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage can be unavailable (private mode, quota); the choice still applies for this session.
  }
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  return preference;
}

export function applyTheme(root: HTMLElement, theme: ResolvedTheme): void {
  root.classList.toggle("dark", theme === "dark");
}
