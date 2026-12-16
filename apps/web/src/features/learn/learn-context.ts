import { useOutletContext } from "react-router";

export type LearnContext = { readonly language: string };

/** The language of the current `/learn/:lang/*` page. Only valid beneath `LearnLayout`. */
export function useLearnLanguage(): string {
  return useOutletContext<LearnContext>().language;
}
