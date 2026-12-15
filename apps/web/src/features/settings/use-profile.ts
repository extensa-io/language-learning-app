import { mePath, meResponseSchema, type MeUpdate } from "@parlot/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { meKeys } from "@/features/auth/me-keys";
import { apiRequest } from "@/lib/api";
import { currentSessionGeneration } from "@/lib/unauthenticated";

/** Saves the display name and puts the returned user straight into the session. */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (update: MeUpdate) => {
      const startedIn = currentSessionGeneration();
      const result = await apiRequest(mePath, meResponseSchema, {
        method: "PATCH",
        body: update,
      });
      // A save that finishes after the session changed must not restore the old account.
      if (result.ok && startedIn === currentSessionGeneration()) {
        // An older `/me` fetch still in flight must not overwrite the new name.
        await queryClient.cancelQueries({ queryKey: meKeys.all });
        if (startedIn === currentSessionGeneration())
          queryClient.setQueryData(meKeys.all, result);
      }
      return result;
    },
  });
}
