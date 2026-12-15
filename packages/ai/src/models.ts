import type { AiProvider } from "@parlot/contracts";

/** Gateway tasks that call a chat model. */
export type ChatTask = "ping" | "gloss";

/**
 * Model per provider for each task. `ping` only proves the credential works, so each
 * provider uses its cheapest current model that supports structured output. Bedrock
 * models are called through the US cross-region inference profile, since the base
 * model IDs do not accept on-demand calls. Bedrock uses Amazon Nova Micro: the shared
 * account has no AWS Marketplace subscription for Claude Haiku 5.5.
 */
export const taskModels = {
  ping: {
    openai: "gpt-6-luna",
    anthropic: "claude-haiku-5-5",
    bedrock: "us.amazon.nova-micro-v1:0",
  },
  // Short dictionary glosses in batches: the same cheap structured-output models.
  gloss: {
    openai: "gpt-6-luna",
    anthropic: "claude-haiku-5-5",
    bedrock: "us.amazon.nova-micro-v1:0",
  },
} as const satisfies Record<ChatTask, Record<AiProvider, string>>;

export const modelFor = (task: ChatTask, provider: AiProvider): string =>
  taskModels[task][provider];
