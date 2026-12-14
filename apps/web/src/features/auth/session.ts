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
import { apiRequest, noContent } from "@/lib/api";
import { markSignedIn, markSignedOut } from "@/lib/unauthenticated";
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

/** Resolves to a `Result`; wrong credentials are an expected failure, not a throw. */
export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: LoginRequest) =>
      apiRequest(loginPath, meResponseSchema, {
        method: "POST",
        body: request,
        ignoreUnauthenticated: true,
      }),
    onSuccess: async (result) => {
      if (!result.ok) return;
      // A different account may have been signed in before: drop its data first.
      await clearSession(queryClient);
      markSignedIn();
      queryClient.setQueryData(meKeys.all, result);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest(logoutPath, noContent, {
        method: "POST",
        ignoreUnauthenticated: true,
      }),
    onSuccess: async (result) => {
      // Logging out is idempotent: clear local state even when the server
      // could not be reached, so the user is never stuck looking signed in.
      if (result.ok || result.error.code === "network_error")
        await clearSession(queryClient);
    },
  });
}
