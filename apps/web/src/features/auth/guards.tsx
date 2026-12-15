import { Navigate, Outlet, useLocation } from "react-router";
import { wasSessionExpired } from "@/lib/unauthenticated";
import { Button } from "@/components/ui/button";
import { NotFoundPage } from "@/routes/not-found";
import type { LoginLocationState } from "./session-events";
import { useMe } from "./use-me";

/** Protects app routes: redirects only when the server says signed out. */
export function AuthGuard() {
  const { state, retry, isFetching } = useMe();
  const location = useLocation();

  switch (state.kind) {
    case "loading":
      return (
        <div
          role="status"
          className="grid min-h-dvh place-items-center text-muted-foreground"
        >
          Loading…
        </div>
      );
    case "signed-out": {
      const from = `${location.pathname}${location.search}${location.hash}`;
      const next: LoginLocationState = {
        from,
        ...(wasSessionExpired() ? { expired: true } : {}),
      };
      return <Navigate to="/login" replace state={next} />;
    }
    case "error":
      return (
        <main className="mx-auto grid min-h-dvh max-w-md place-content-center gap-4 p-6 text-center">
          <h1 className="text-2xl font-semibold">
            We couldn&apos;t check your session
          </h1>
          <p role="alert" className="text-muted-foreground">
            Something got in the way. Your work is safe, so please try again.
          </p>
          <Button onClick={retry} disabled={isFetching}>
            Try again
          </Button>
        </main>
      );
    case "signed-in":
      return <Outlet />;
  }
}

/** Cosmetic: the server enforces roles. Learners see the not-found treatment. */
export function AdminGuard() {
  const { state } = useMe();
  if (state.kind !== "signed-in" || state.me.user.role !== "admin")
    return <NotFoundPage />;
  return <Outlet />;
}
