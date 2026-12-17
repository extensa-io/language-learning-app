import type { UserSummary } from "@parlot/contracts";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "./confirm-dialog";
import { useUpdateUser } from "./use-admin-users";

const selfExplanation =
  "You can't do this to your own account, so you can't lock yourself out.";
const failureMessage = "We couldn't save that change. Please try again.";

/** Sends at once, shows the new state straight away and rolls back on failure. */
export function SharedKeySwitch({ user }: { user: UserSummary }) {
  const update = useUpdateUser();
  return (
    <Switch
      aria-label={`Shared key for ${user.email}`}
      checked={user.sharedKeyEnabled}
      disabled={update.isPending}
      onCheckedChange={(checked) => {
        void update
          .mutateAsync({
            id: user.id,
            update: { sharedKeyEnabled: checked },
            optimistic: true,
          })
          .then((result) => {
            if (!result.ok) toast.error(failureMessage);
          })
          .catch(() => {
            toast.error(failureMessage);
          });
      }}
    />
  );
}

/** Switches the account between learner and admin, after a confirmation. */
export function RoleControl({
  user,
  isSelf,
}: {
  user: UserSummary;
  isSelf: boolean;
}) {
  const update = useUpdateUser();
  // The change this dialog was opened for. If the account's role moves on while
  // it is open (another admin, or a save that finished unseen), the dialog
  // closes so the admin has to decide again against the current state.
  const [opened, setOpened] = useState<{
    from: UserSummary["role"];
    to: UserSummary["role"];
  } | null>(null);
  const next = user.role === "admin" ? "learner" : "admin";
  const target = opened?.to ?? next;
  // The account moved on: forget the intent, so it cannot reopen if the role
  // later returns to what it was.
  if (opened !== null && opened.from !== user.role) setOpened(null);
  const roleDialogOpen = opened !== null;
  const explainId = `role-${user.id}-why`;
  const blocked = isSelf && next === "learner";

  return (
    <div className="space-y-1">
      <Button
        variant="outline"
        size="sm"
        disabled={blocked}
        aria-label={`${next === "admin" ? "Make admin" : "Make learner"} for ${user.email}`}
        aria-describedby={blocked ? explainId : undefined}
        onClick={() => {
          setOpened({ from: user.role, to: next });
        }}
      >
        {next === "admin" ? "Make admin" : "Make learner"}
      </Button>
      {blocked && (
        <p
          id={explainId}
          className="max-w-56 text-xs whitespace-normal text-muted-foreground"
        >
          {selfExplanation}
        </p>
      )}
      <ConfirmDialog
        key={opened ? `${opened.from}-${opened.to}` : "closed"}
        open={roleDialogOpen}
        onOpenChange={(open) => {
          if (!open) setOpened(null);
        }}
        title={`Make ${user.displayName} ${target === "admin" ? "an admin" : "a learner"}?`}
        description={`${user.email} will be signed out of every session now and will have ${target === "admin" ? "admin access to account management" : "learner access only"} when they sign in again.`}
        confirmLabel={target === "admin" ? "Make admin" : "Make learner"}
        onConfirm={async () => {
          const result = await update.mutateAsync({
            id: user.id,
            update: { role: target },
          });
          return result.ok ? null : result.error.message;
        }}
      />
    </div>
  );
}

/** Disables or re-enables the account, after a confirmation. */
export function StatusControl({
  user,
  isSelf,
}: {
  user: UserSummary;
  isSelf: boolean;
}) {
  const update = useUpdateUser();
  const disabling = user.status === "active";
  const explainId = `status-${user.id}-why`;
  const blocked = isSelf && disabling;
  // Like the role dialog: it keeps the change it opened for and closes if the
  // account's status moves on underneath it.
  const [opened, setOpened] = useState<{
    from: UserSummary["status"];
    to: UserSummary["status"];
  } | null>(null);
  const targetStatus = opened?.to ?? (disabling ? "disabled" : "active");
  if (opened !== null && opened.from !== user.status) setOpened(null);
  const statusDialogOpen = opened !== null;
  const confirmDisabling = targetStatus === "disabled";

  return (
    <div className="space-y-1">
      <Button
        variant="outline"
        size="sm"
        disabled={blocked}
        aria-label={`${disabling ? "Disable" : "Enable"} ${user.email}`}
        aria-describedby={blocked ? explainId : undefined}
        onClick={() => {
          setOpened({
            from: user.status,
            to: disabling ? "disabled" : "active",
          });
        }}
      >
        {disabling ? "Disable" : "Enable"}
      </Button>
      {blocked && (
        <p
          id={explainId}
          className="max-w-56 text-xs whitespace-normal text-muted-foreground"
        >
          {selfExplanation}
        </p>
      )}
      <ConfirmDialog
        key={opened ? `${opened.from}-${opened.to}` : "closed"}
        open={statusDialogOpen}
        onOpenChange={(open) => {
          if (!open) setOpened(null);
        }}
        title={`${confirmDisabling ? "Disable" : "Enable"} ${user.displayName}?`}
        description={
          confirmDisabling
            ? `${user.email} will be signed out immediately and won't be able to sign in until you enable the account again.`
            : `${user.email} will be able to sign in again.`
        }
        confirmLabel={confirmDisabling ? "Disable account" : "Enable account"}
        onConfirm={async () => {
          const result = await update.mutateAsync({
            id: user.id,
            update: { status: targetStatus },
          });
          return result.ok ? null : result.error.message;
        }}
      />
    </div>
  );
}
