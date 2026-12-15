import {
  loginPath,
  logoutPath,
  meResponseSchema,
  type LoginRequest,
} from "@parlot/contracts";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { err } from "@parlot/contracts";
import { apiRequest, noContent } from "@/lib/api";
import {
  currentSessionGeneration,
  markSignedIn,
  markSignedOut,
} from "@/lib/unauthenticated";
import { meKeys } from "./me-keys";

/**
 * Cancels in-flight requests before clearing, so a late response from the
 * previous session cannot repopulate the cache.
 */
export async function clearSession(queryClient: QueryClient): Promise<void> {
  markSignedOut();
  await queryClient.cancelQueries();
  queryClient.clear();
}

/**
 * The session was lost while the app is open. Drops every cached query except
 * `me`, which is updated in place so mounted observers (the auth guard) see
 * the signed-out result immediately.
 */
export async function expireSession(queryClient: QueryClient): Promise<void> {
  markSignedOut();
  await queryClient.cancelQueries();
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== meKeys.all[0],
  });
  queryClient.setQueryData(
    meKeys.all,
    err({ code: "unauthenticated", message: "Please sign in again." } as const),
  );
}

/**
 * Resolves to a `Result`; wrong credentials are an expected failure, not a
 * throw. A login that finishes after the session changed (for example a
 * logout in between) is not applied.
 */
export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (request: LoginRequest) => {
      const startedIn = currentSessionGeneration();
      const result = await apiRequest(loginPath, meResponseSchema, {
        method: "POST",
        body: request,
        ignoreUnauthenticated: true,
      });
      if (result.ok && startedIn === currentSessionGeneration()) {
        // A different account may have been signed in before: drop its data first.
        await clearSession(queryClient);
        markSignedIn();
        queryClient.setQueryData(meKeys.all, result);
      }
      return result;
    },
  });
}

export type LogoutOutcome = "signed-out" | "failed" | "superseded";

/**
 * Signs out the session that started the request. Logout is idempotent, so an
 * already-expired session counts as signed out; any other failure keeps the
 * user signed in. A completion that belongs to an earlier session is
 * "superseded" and never touches the current one.
 */
export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<LogoutOutcome> => {
      const startedIn = currentSessionGeneration();
      const result = await apiRequest(logoutPath, noContent, {
        method: "POST",
        ignoreUnauthenticated: true,
      });
      if (startedIn !== currentSessionGeneration()) return "superseded";
      if (!result.ok && result.error.code !== "unauthenticated")
        return "failed";
      await clearSession(queryClient);
      return "signed-out";
    },
  });
}
