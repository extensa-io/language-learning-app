import { mePath, meResponseSchema, type MeUpdate } from "@parlot/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { meKeys } from "@/features/auth/me-keys";
import { apiRequest } from "@/lib/api";

/** Saves the display name and puts the returned user straight into the session. */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (update: MeUpdate) => {
      const result = await apiRequest(mePath, meResponseSchema, {
        method: "PATCH",
        body: update,
      });
      if (result.ok) queryClient.setQueryData(meKeys.all, result);
      return result;
    },
  });
}
