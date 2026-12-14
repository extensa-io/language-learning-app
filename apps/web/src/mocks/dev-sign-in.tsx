import type { LoginRequest } from "@parlot/contracts";
import { Button } from "@/components/ui/button";
import { mockAccounts, mockPassword, type MockUserKey } from "./fixtures/auth";

const labels: Record<MockUserKey, string> = {
  learner: "Sign in as learner",
  admin: "Sign in as admin",
};

/** Development-only shortcut, loaded dynamically when mock mode is on. */
export function DevSignIn({
  onSignIn,
  disabled,
}: {
  onSignIn: (values: LoginRequest) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-2 border-t pt-4">
      <p className="text-xs text-muted-foreground">Mock data shortcuts</p>
      <div className="flex gap-2">
        {(Object.keys(labels) as MockUserKey[]).map((key) => (
          <Button
            key={key}
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => {
              onSignIn({
                email: mockAccounts[key].user.email,
                password: mockPassword,
              });
            }}
          >
            {labels[key]}
          </Button>
        ))}
      </div>
    </div>
  );
}
