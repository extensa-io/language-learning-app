import {
  progressPath,
  progressSummarySchema,
  type ProgressSummary,
} from "@parlot/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { failureOf, unwrap } from "./api-failure";
import { learnKeys } from "./learn-keys";

export function useProgress(language: string) {
  const query = useQuery({
    queryKey: learnKeys.progress(language),
    queryFn: async ({ signal }): Promise<ProgressSummary> =>
      unwrap(
        await apiRequest(progressPath(language), progressSummarySchema, {
          signal,
        }),
      ),
    networkMode: "always",
    retry: false,
  });
  return {
    progress: query.data,
    isLoading: query.isPending,
    error: failureOf(query.error),
    retry: () => {
      void query.refetch();
    },
  };
}
