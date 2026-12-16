import type { LanguageSummary } from "@parlot/contracts";

/** The language's name, or its code while names are still loading. */
export function languageLabel(
  code: string,
  languages: readonly LanguageSummary[] | undefined,
): string {
  return languages?.find((language) => language.code === code)?.name ?? code;
}
