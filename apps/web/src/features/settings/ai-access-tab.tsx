import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/constants";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/auth/use-me";
import { ProviderCard } from "./provider-card";
import { providerOrder } from "./providers";
import { SourceBanner } from "./source-banner";
import { TestAiAccess } from "./test-ai-access";
import { useAiAccess } from "./use-ai-access";

export function AiAccessTab() {
  const { state } = useMe();
  const access = useAiAccess();

  return (
    <div className="max-w-2xl space-y-6">
      {state.kind === "signed-in" && (
        <SourceBanner source={state.me.ai.source} keys={access.keys} />
      )}
      {access.isLoading && <Skeleton className="h-40 w-full" />}
      {access.error && (
        <div role="alert" className="space-y-2">
          <p>We couldn't load your saved keys.</p>
          <Button variant="outline" onClick={access.retry}>
            Try again
          </Button>
        </div>
      )}
      {access.keys && (
        <div className="grid gap-4 sm:grid-cols-2">
          {providerOrder.map((provider) => (
            <ProviderCard
              key={provider}
              provider={provider}
              saved={access.keys?.find((key) => key.provider === provider)}
              otherKeySaved={
                access.keys?.some((key) => key.provider !== provider) ?? false
              }
            />
          ))}
        </div>
      )}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Test AI access</h2>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Sends one short request using whichever key your AI features use
            right now.
          </p>
          <TestAiAccess
            key={`${state.kind === "signed-in" ? `${state.me.user.id}:${state.me.ai.source}` : ""}:${(access.keys ?? []).map((k) => `${k.provider}${k.last4}${k.createdAt}`).join(",")}`}
          />
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">
        Your keys are stored encrypted. {APP_NAME} only ever shows the last four
        characters.
      </p>
    </div>
  );
}
