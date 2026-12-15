import type { Gateway } from "@parlot/ai";
import { glossBatchMax } from "@parlot/ai";
import type {
  ApiKeysRepository,
  LexemeDocument,
  LexemesRepository,
  UserDocument,
} from "@parlot/db";

export type GlossFillerDeps = {
  readonly gateway: Gateway;
  readonly apiKeys: ApiKeysRepository;
  readonly lexemes: LexemesRepository;
  /** Display name of a language code, for the prompt. */
  readonly languageName: (language: string) => Promise<string>;
  readonly now?: () => Date;
};

/** Called with the gateway failure so routes can log it without user content. */
export type GlossFailureLog = (detail: {
  readonly code: "needs_api_key" | "provider_error";
  readonly reason?: string;
}) => void;

export type GlossFiller = {
  /**
   * English glosses for `lexemes` by lexeme id (hex). Missing glosses of one
   * language (the first lexeme's) are generated in one gateway call with the user's
   * key source and cached on the shared lexeme. When the gateway cannot answer, or
   * a lemma is missing from its answer, that gloss is `null` and the call still
   * succeeds. Database failures propagate.
   */
  readonly fill: (
    user: UserDocument,
    lexemes: readonly LexemeDocument[],
    onFailure?: GlossFailureLog,
  ) => Promise<Map<string, string | null>>;
};

const keyOf = (lemma: string, pos: string): string => `${lemma}\u0000${pos}`;

export const createGlossFiller = (deps: GlossFillerDeps): GlossFiller => ({
  fill: async (user, lexemes, onFailure) => {
    const glosses = new Map<string, string | null>();
    const missing: LexemeDocument[] = [];
    for (const lexeme of lexemes) {
      const cached = lexeme.glosses.en?.text;
      glosses.set(lexeme._id.toHexString(), cached ?? null);
      if (cached === undefined) missing.push(lexeme);
    }
    const first = missing[0];
    if (first === undefined) return glosses;

    // One language and one batch per call; callers pass a single language's words.
    const batch = missing
      .filter((lexeme) => lexeme.language === first.language)
      .slice(0, glossBatchMax);
    const result = await deps.gateway.gloss(
      {
        userKeys: await deps.apiKeys.decryptedKeys(user._id),
        sharedKeyEnabled: user.sharedKeyEnabled,
      },
      {
        language: first.language,
        languageName: await deps.languageName(first.language),
        lemmas: batch.map(({ lemma, pos }) => ({ lemma, pos })),
      },
    );
    if (!result.ok) {
      onFailure?.(
        result.error.code === "needs_api_key"
          ? { code: "needs_api_key" }
          : { code: "provider_error", reason: result.error.reason },
      );
      return glosses;
    }

    const answered = new Map(
      result.value.output.glosses.map((entry) => [
        keyOf(entry.lemma, entry.pos),
        entry.gloss,
      ]),
    );
    const generatedAt = (deps.now ?? (() => new Date()))();
    for (const lexeme of batch) {
      const text = answered.get(keyOf(lexeme.lemma, lexeme.pos));
      if (text === undefined) continue;
      await deps.lexemes.setEnglishGloss(lexeme._id, {
        text,
        model: result.value.model,
        generatedAt,
      });
      glosses.set(lexeme._id.toHexString(), text);
    }
    return glosses;
  },
});
