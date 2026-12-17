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
  otherKeySaved,
}: {
  provider: ApiKeyProvider;
  saved: ApiKeySummary | undefined;
  /** Another provider's key is saved, so AI features would keep using it. */
  otherKeySaved: boolean;
}) {
  const label = providerLabels[provider];
  const [replacing, setReplacing] = useState(false);
  // The dialog is bound to the key it was opened for: if that key is replaced
  // (for example in another tab) it closes instead of deleting the new one.
  const [confirmingFor, setConfirmingFor] = useState<string | null>(null);
  const remove = useDeleteApiKey();
  const confirming = saved !== undefined && confirmingFor === saved.createdAt;

  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold">{label}</h2>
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
                disabled={remove.isPending}
                onClick={() => {
                  setReplacing(true);
                }}
              >
                Replace
              </Button>
              <Button
                variant="outline"
                disabled={remove.isPending}
                onClick={() => {
                  setConfirmingFor(saved.createdAt);
                }}
              >
                Delete
              </Button>
            </div>
          </>
        )}
      </CardContent>
      <Dialog
        open={confirming}
        onOpenChange={(open) => {
          // Stay open while the delete is running, so the card cannot change underneath it.
          if (remove.isPending) return;
          setConfirmingFor(open && saved ? saved.createdAt : null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your {label} key?</DialogTitle>
            <DialogDescription>
              {saved
                ? `This removes the ${label} key that is saved now (ending ••••${saved.last4}). `
                : ""}
              {otherKeySaved
                ? "AI features keep using your other saved key."
                : "AI features will use the shared key if an admin turned it on for you. Otherwise they stay unavailable until you add a key again."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" disabled={remove.isPending}>
                Keep key
              </Button>
            </DialogClose>
            <Button
              disabled={remove.isPending}
              onClick={() => {
                void remove.mutateAsync(provider).then((result) => {
                  setConfirmingFor(null);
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
