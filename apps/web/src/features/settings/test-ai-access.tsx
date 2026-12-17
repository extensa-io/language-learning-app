import type { ApiClientErrorCode } from "@/lib/api";
import { APP_NAME } from "@/constants";
import { Button } from "@/components/ui/button";
import { providerLabels } from "./providers";
import { useTestAiAccess } from "./use-ai-access";

const guidance: Partial<Record<ApiClientErrorCode, string>> = {
  needs_api_key:
    "There's no AI key to test yet. Add your own key above, or ask an admin to turn on shared access. Flashcards still work in the meantime.",
  provider_error:
    "The provider didn't accept the request. Check that your key is correct and still active, then try again.",
  rate_limited: "That was a few too many tests. Wait a minute and try again.",
  network_error: `We couldn't reach ${APP_NAME}. Check your connection and try again.`,
};
const fallbackGuidance =
  "Something went wrong while testing. Please try again in a moment.";

const sourceProviderLabels = {
  ...providerLabels,
  bedrock: "Amazon Bedrock",
} as const;

export function TestAiAccess() {
  const test = useTestAiAccess();
  const result = test.data;
  return (
    <div className="space-y-3">
      <Button
        onClick={() => {
          test.mutate();
        }}
        disabled={test.isPending}
      >
        {test.isPending ? "Testing…" : "Test AI access"}
      </Button>
      <div aria-live="polite">
        {result?.ok === true && (
          <div role="status" className="rounded-lg border p-3 text-sm">
            <p className="font-medium">AI access works.</p>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3">
              <dt className="text-muted-foreground">Provider</dt>
              <dd>{sourceProviderLabels[result.value.provider]}</dd>
              <dt className="text-muted-foreground">Model</dt>
              <dd>{result.value.model}</dd>
              <dt className="text-muted-foreground">Response time</dt>
              <dd>{result.value.latencyMs} ms</dd>
            </dl>
          </div>
        )}
        {result?.ok === false && (
          <p role="alert" className="text-sm text-destructive">
            {guidance[result.error.code] ?? fallbackGuidance}
          </p>
        )}
      </div>
    </div>
  );
}
