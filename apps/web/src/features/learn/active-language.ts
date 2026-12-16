import { languageCodeSchema, type Enrollment } from "@parlot/contracts";

const storageKey = "parlot.activeLanguage";

/** The stored choice, or `null` when it is missing, invalid or storage is unavailable. */
export function readActiveLanguage(): string | null {
  try {
    const parsed = languageCodeSchema.safeParse(
      window.localStorage.getItem(storageKey),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function storeActiveLanguage(language: string): void {
  try {
    window.localStorage.setItem(storageKey, language);
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for the session only.
  }
}

/** The stored language when still enrolled, else the first enrollment, else `null`. */
export function resolveActiveLanguage(
  enrollments: readonly Enrollment[],
  stored: string | null,
): string | null {
  if (stored !== null && enrollments.some((e) => e.language === stored))
    return stored;
  return enrollments[0]?.language ?? null;
}
