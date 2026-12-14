import { mePath, meResponseSchema, type MeResponse } from "@parlot/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, type ApiClientError } from "@/lib/api";
import { markSignedIn, markSignedOut } from "@/lib/unauthenticated";
import { meKeys } from "./me-keys";

class MeFailure extends Error {
  constructor(readonly failure: ApiClientError) {
    super(failure.message);
  }
}

export type SessionState =
  | { readonly kind: "loading" }
  | { readonly kind: "signed-in"; readonly me: MeResponse }
  | { readonly kind: "signed-out" }
  | { readonly kind: "error"; readonly error: ApiClientError };

/**
 * The single source of truth for who is signed in. Signed out is the
 * `unauthenticated` result, never a separate store.
 */
export function useMe() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: meKeys.all,
    queryFn: async ({ signal }) => {
      const result = await apiRequest(mePath, meResponseSchema, { signal });
      if (result.ok) {
        // A different account replaced the session (for example in another
        // tab): drop everything the previous account had cached.
        const previous = queryClient.getQueryData<
          Awaited<ReturnType<typeof apiRequest<typeof meResponseSchema>>>
        >(meKeys.all);
        if (previous?.ok && previous.value.user.id !== result.value.user.id) {
          queryClient.removeQueries({
            predicate: (query) => query.queryKey[0] !== meKeys.all[0],
          });
          // A new account is a new session: earlier requests no longer count.
          markSignedOut();
        }
        markSignedIn();
      }
      // Only a success or an explicit sign-out becomes query data. Any other
      // failure throws, so an established session survives a transient error.
      if (!result.ok && result.error.code !== "unauthenticated")
        throw new MeFailure(result.error);
      return result;
    },
    networkMode: "always",
    retry: false,
  });

  const state: SessionState = (() => {
    if (query.data === undefined) {
      if (query.error instanceof MeFailure)
        return { kind: "error", error: query.error.failure };
      return { kind: "loading" };
    }
    if (query.data.ok) return { kind: "signed-in", me: query.data.value };
    return { kind: "signed-out" };
  })();

  return {
    state,
    isFetching: query.isFetching,
    retry: () => {
      void query.refetch();
    },
  };
}
