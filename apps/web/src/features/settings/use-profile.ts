import {
  mePath,
  meResponseSchema,
  type MeResponse,
  type MeUpdate,
  type Result,
} from "@parlot/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { meKeys } from "@/features/auth/me-keys";
import { apiRequest, type ApiClientError } from "@/lib/api";
import {
  currentSessionGeneration,
  markSignedIn,
  markSignedOut,
} from "@/lib/unauthenticated";

export type ProfileSaveOutcome =
  | { readonly kind: "saved"; readonly me: MeResponse }
  | { readonly kind: "failed"; readonly error: ApiClientError }
  /** The session changed while saving: nothing is applied and nothing is announced. */
  | { readonly kind: "superseded" };

/** Saves the display name and puts the returned user straight into the session. */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (update: MeUpdate): Promise<ProfileSaveOutcome> => {
      const startedIn = currentSessionGeneration();
      const result = await apiRequest(mePath, meResponseSchema, {
        method: "PATCH",
        body: update,
      });
      // A save that finishes after the session changed must not restore the old account.
      if (startedIn !== currentSessionGeneration())
        return { kind: "superseded" };
      if (!result.ok) return { kind: "failed", error: result.error };

      // An older `/me` fetch still in flight must not overwrite the new name.
      await queryClient.cancelQueries({ queryKey: meKeys.all });
      if (startedIn !== currentSessionGeneration())
        return { kind: "superseded" };

      // The cookie may already belong to a different account (switched in
      // another tab). Drop what the previous account had cached, as `useMe`
      // does, and treat this form's save as not its own.
      const previous = queryClient.getQueryData<
        Result<MeResponse, ApiClientError>
      >(meKeys.all);
      const switched =
        previous?.ok === true &&
        previous.value.user.id !== result.value.user.id;
      if (switched) {
        queryClient.removeQueries({
          predicate: (query) => query.queryKey[0] !== meKeys.all[0],
        });
        markSignedOut();
        markSignedIn();
      }
      queryClient.setQueryData(meKeys.all, result);
      return switched
        ? { kind: "superseded" }
        : { kind: "saved", me: result.value };
    },
  });
}
