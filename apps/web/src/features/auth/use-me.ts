import { mePath, meResponseSchema, type MeResponse } from "@parlot/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, type ApiClientError } from "@/lib/api";
import { markSignedIn } from "@/lib/unauthenticated";
import { meKeys } from "./me-keys";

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
  const query = useQuery({
    queryKey: meKeys.all,
    queryFn: async ({ signal }) => {
      const result = await apiRequest(mePath, meResponseSchema, { signal });
      if (result.ok) markSignedIn();
      return result;
    },
    networkMode: "always",
    retry: false,
  });

  const state: SessionState = (() => {
    if (query.data === undefined) return { kind: "loading" };
    if (query.data.ok) return { kind: "signed-in", me: query.data.value };
    if (query.data.error.code === "unauthenticated")
      return { kind: "signed-out" };
    return { kind: "error", error: query.data.error };
  })();

  return {
    state,
    isFetching: query.isFetching,
    retry: () => {
      void query.refetch();
    },
  };
}
