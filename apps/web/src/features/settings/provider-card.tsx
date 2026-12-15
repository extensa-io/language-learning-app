import type { ApiKeyProvider, ApiKeySummary } from "@parlot/contracts";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { KeyForm } from "./key-form";
import { providerLabels } from "./providers";
import { useDeleteApiKey } from "./use-ai-access";

export function ProviderCard({
  provider,
  saved,
}: {
  provider: ApiKeyProvider;
  saved: ApiKeySummary | undefined;
}) {
  const label = providerLabels[provider];
  const [replacing, setReplacing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const remove = useDeleteApiKey();

  return (
    <Card>
      <CardHeader>
        <h3 className="text-lg font-semibold">{label}</h3>
      </CardHeader>
      <CardContent className="space-y-3">
        {saved === undefined ? (
          <KeyForm
            provider={provider}
            submitLabel="Add key"
            onSaved={() => {
              toast.success(`${label} key saved.`);
            }}
          />
        ) : replacing ? (
          <KeyForm
            provider={provider}
            submitLabel="Replace key"
            onSaved={() => {
              setReplacing(false);
              toast.success(`${label} key replaced.`);
            }}
            onCancel={() => {
              setReplacing(false);
            }}
          />
        ) : (
          <>
            <p>Key ending in ••••{saved.last4}</p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setReplacing(true);
                }}
              >
                Replace
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setConfirming(true);
                }}
              >
                Delete
              </Button>
            </div>
          </>
        )}
      </CardContent>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your {label} key?</DialogTitle>
            <DialogDescription>
              AI features will use the shared key if an admin turned it on for
              you. Otherwise they stay unavailable until you add a key again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Keep key</Button>
            </DialogClose>
            <Button
              disabled={remove.isPending}
              onClick={() => {
                void remove.mutateAsync(provider).then((result) => {
                  setConfirming(false);
                  if (result.ok) toast.success(`${label} key deleted.`);
                  else
                    toast.error(
                      "We couldn't delete that key. Please try again.",
                    );
                });
              }}
            >
              Delete key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
