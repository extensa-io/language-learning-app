import { describe, expect, it } from "vitest";
import { createGateway } from "./gateway.ts";
import { taskModels } from "./models.ts";
import {
  glossInputSchema,
  glossOutputSchema,
  glossPrompt,
  glossPromptVersion,
} from "./prompts/gloss.ts";
import type { KeyContext } from "./resolve.ts";
import { answerWith } from "./test-support.ts";

const bedrock = {
  accessKeyId: "AKIASECRETACCESSKEYID",
  secretAccessKey: "bedrock-SECRET-secret-access-key-3333",
  region: "us-east-1",
};
const openai: KeyContext = {
  userKeys: { openai: "sk-openai-SECRET-1111111111111111" },
  sharedKeyEnabled: false,
};
const input = {
  language: "es-ES",
  languageName: "Spanish",
  lemmas: [
    { lemma: "tener", pos: "VERB" },
    { lemma: "reunión", pos: "NOUN" },
  ],
};
const answer = {
  glosses: [
    { lemma: "tener", pos: "VERB", gloss: "to have" },
    { lemma: "reunión", pos: "NOUN", gloss: "meeting" },
  ],
};

const gateway = (text: string) => {
  const stub = answerWith(text);
  return {
    ...stub,
    gateway: createGateway({ bedrock, maxRetries: 0, fetch: stub.fetch }),
  };
};

describe("gloss task", () => {
  it("returns schema-valid glosses with the source and model", async () => {
    const { gateway: g, calls } = gateway(JSON.stringify(answer));
    const result = await g.gloss(openai, input);
    expect(result).toMatchObject({
      ok: true,
      value: {
        source: "byok",
        provider: "openai",
        model: taskModels.gloss.openai,
        output: answer,
      },
    });
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(calls[0]?.body)).toContain("reunión");
  });

  it("rejects a gloss longer than 8 words as invalid output", async () => {
    const long = {
      glosses: [
        {
          lemma: "tener",
          pos: "VERB",
          gloss: "to have or hold or own or possess something",
        },
      ],
    };
    const result = await gateway(JSON.stringify(long)).gateway.gloss(
      openai,
      input,
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "provider_error", reason: "invalid_output" },
    });
  });

  it("needs an API key without calling a provider", async () => {
    const { gateway: g, calls } = gateway(JSON.stringify(answer));
    const result = await g.gloss(
      { userKeys: {}, sharedKeyEnabled: false },
      input,
    );
    expect(result).toStrictEqual({
      ok: false,
      error: { code: "needs_api_key" },
    });
    expect(calls).toHaveLength(0);
  });

  it("bounds the batch at 50 lemmas", () => {
    const lemmas = Array.from({ length: 51 }, (_, i) => ({
      lemma: `palabra${String(i)}`,
      pos: "NOUN",
    }));
    expect(glossInputSchema.safeParse({ ...input, lemmas }).success).toBe(
      false,
    );
    expect(glossInputSchema.safeParse({ ...input, lemmas: [] }).success).toBe(
      false,
    );
  });

  it("validates the output schema", () => {
    expect(glossOutputSchema.safeParse(answer).success).toBe(true);
    expect(
      glossOutputSchema.safeParse({
        glosses: [{ lemma: "tener", pos: "VERB", gloss: "" }],
      }).success,
    ).toBe(false);
    expect(
      glossOutputSchema.safeParse({ ...answer, userId: "x" }).success,
    ).toBe(false);
  });

  it("is a versioned prompt that names the language", () => {
    const prompt = glossPrompt(input);
    expect(prompt.version).toBe(glossPromptVersion);
    expect(prompt.prompt).toContain("Spanish (es-ES)");
  });
});
