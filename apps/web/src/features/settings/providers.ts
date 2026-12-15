import type { ApiKeyProvider } from "@parlot/contracts";

export const providerLabels: Readonly<Record<ApiKeyProvider, string>> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
};

export const providerOrder: readonly ApiKeyProvider[] = ["openai", "anthropic"];
