import type { AiSource, ApiKeySummary } from "@parlot/contracts";
import { providerLabels, providerOrder } from "./providers";

/** Says what AI features use right now. The backend decides; this only describes it. */
function describeSource(
  source: AiSource,
  keys: readonly ApiKeySummary[] | undefined,
): { title: string; detail: string } {
  switch (source) {
    case "byok": {
      const names = providerOrder
        .filter((p) => keys?.some((key) => key.provider === p))
        .map((p) => providerLabels[p]);
      return {
        title:
          names.length === 1
            ? `Using your own ${names[0] ?? ""} key`
            : "Using your own keys",
        detail:
          names.length > 1
            ? `Saved keys: ${names.join(" and ")}. Use Test AI access to see which one answers.`
            : "AI features run on the key you saved below.",
      };
    }
    case "shared":
      return {
        title: "Using the shared key",
        detail:
          "An admin turned on shared access for you. Add your own key any time and it will be used instead.",
      };
    case "none":
      return {
        title: "No AI access yet",
        detail:
          "AI explanations and generated exercises are unavailable until you add a key or an admin turns on shared access. Flashcards still work.",
      };
  }
}

export function SourceBanner({
  source,
  keys,
}: {
  source: AiSource;
  keys: readonly ApiKeySummary[] | undefined;
}) {
  const { title, detail } = describeSource(source, keys);
  return (
    <div
      role="status"
      data-source={source}
      className="rounded-lg border bg-muted/50 p-4"
    >
      <p className="font-medium">{title}</p>
      <p className="text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}
