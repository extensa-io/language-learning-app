import { LogOut, UserRound } from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLogout } from "@/features/auth/session";
import { useMe } from "@/features/auth/use-me";
import { ThemeToggle } from "@/theme/theme-toggle";

export function AccountMenu({ align }: { align: "start" | "end" }) {
  const { state } = useMe();
  const logout = useLogout();
  const navigate = useNavigate();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Account menu">
          <UserRound aria-hidden="true" className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-48">
        {state.kind === "signed-in" && (
          <>
            <DropdownMenuLabel className="truncate">
              {state.me.user.displayName}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        )}
        <ThemeToggle />
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={logout.isPending}
          onSelect={() => {
            void logout.mutateAsync().then((outcome) => {
              if (outcome === "signed-out")
                void navigate("/login", { replace: true });
              else if (outcome === "failed")
                toast.error("We couldn't sign you out. Please try again.");
            });
          }}
        >
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
