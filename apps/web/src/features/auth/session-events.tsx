import { useQueryClient } from "@tanstack/react-query";
import { err } from "@parlot/contracts";
import { useEffect } from "react";
import { Outlet } from "react-router";
import { registerUnauthenticatedHandler } from "@/lib/unauthenticated";
import { meKeys } from "./me-keys";
import { clearSession } from "./session";

export type LoginLocationState = {
  readonly from?: string;
  readonly expired?: boolean;
};

/**
 * Root route: reacts once to a lost session anywhere in the app. It clears
 * every cached query and records the signed-out result, so the auth guard
 * performs the single redirect to login.
 */
export function SessionEvents() {
  const queryClient = useQueryClient();

  useEffect(
    () =>
      registerUnauthenticatedHandler(() => {
        void clearSession(queryClient).then(() => {
          queryClient.setQueryData(
            meKeys.all,
            err({
              code: "unauthenticated",
              message: "Please sign in again.",
            }),
          );
        });
      }),
    [queryClient],
  );

  return <Outlet />;
}
