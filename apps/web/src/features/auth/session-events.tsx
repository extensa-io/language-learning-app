import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Outlet } from "react-router";
import { registerUnauthenticatedHandler } from "@/lib/unauthenticated";
import { expireSession } from "./session";

export type LoginLocationState = {
  readonly from?: string;
  readonly expired?: boolean;
};

/**
 * Root route: reacts once to a lost session anywhere in the app. It clears
 * cached data and records the signed-out result, so the auth guard performs
 * the single redirect to login.
 */
export function SessionEvents() {
  const queryClient = useQueryClient();

  useEffect(
    () =>
      registerUnauthenticatedHandler(() => {
        void expireSession(queryClient);
      }),
    [queryClient],
  );

  return <Outlet />;
}
