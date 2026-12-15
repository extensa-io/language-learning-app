import {
  aiTestPath,
  aiTestResultSchema,
  apiKeyListResponseSchema,
  apiKeyPath,
  apiKeySummarySchema,
  apiKeysPath,
  type ApiKeyProvider,
  type ApiKeyPut,
  type ApiKeySummary,
  type Result,
} from "@parlot/contracts";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { meKeys } from "@/features/auth/me-keys";
import { apiRequest, noContent, type ApiClientError } from "@/lib/api";
import { aiAccessKeys } from "./ai-keys";

class AiAccessFailure extends Error {
  constructor(readonly failure: ApiClientError) {
    super(failure.message);
  }
}

/** The saved keys (provider and last four only). Which source is active comes from `useMe`. */
export function useAiAccess() {
  const query = useQuery({
    queryKey: aiAccessKeys.keys,
    queryFn: async ({ signal }) => {
      const result = await apiRequest(apiKeysPath, apiKeyListResponseSchema, {
        signal,
      });
      if (!result.ok) throw new AiAccessFailure(result.error);
      return result.value.keys;
    },
    networkMode: "always",
    retry: false,
  });
  return {
    keys: query.data,
    isLoading: query.isPending,
    error:
      query.error instanceof AiAccessFailure ? query.error.failure : undefined,
    retry: () => {
      void query.refetch();
    },
  };
}

/** A key change also changes which source `/api/me` reports. */
function refreshAiAccess(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: aiAccessKeys.all });
  void queryClient.invalidateQueries({ queryKey: meKeys.all });
}

/**
 * Deliberately not `useMutation`: a mutation keeps its variables in the
 * mutation cache, and the variables here are the secret key. The key exists
 * only inside this call.
 */
export function useSaveApiKey() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<ApiKeyProvider | null>(null);
  const save = useCallback(
    async (
      provider: ApiKeyProvider,
      request: ApiKeyPut,
    ): Promise<Result<ApiKeySummary, ApiClientError>> => {
      setPending(provider);
      try {
        const result = await apiRequest(
          apiKeyPath(provider),
          apiKeySummarySchema,
          { method: "PUT", body: request },
        );
        if (result.ok) refreshAiAccess(queryClient);
        return result;
      } finally {
        setPending(null);
      }
    },
    [queryClient],
  );
  return { save, pending };
}

export function useDeleteApiKey() {
  const queryClient = useQueryClient();
  return useMutation({
    // Fail at once when offline instead of queueing and running later, possibly for another account.
    networkMode: "always",
    mutationFn: async (provider: ApiKeyProvider) => {
      const result = await apiRequest(apiKeyPath(provider), noContent, {
        method: "DELETE",
      });
      if (result.ok) refreshAiAccess(queryClient);
      return result;
    },
  });
}

export function useTestAiAccess() {
  return useMutation({
    networkMode: "always",
    mutationFn: () =>
      apiRequest(aiTestPath, aiTestResultSchema, { method: "POST" }),
  });
}
