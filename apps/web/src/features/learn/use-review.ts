import {
  reviewQueuePath,
  reviewQueueSchema,
  reviewResultSchema,
  reviewsPath,
  type ReviewAnswer,
  type ReviewResult,
  type Result,
} from "@parlot/contracts";
import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiRequest, type ApiClientError } from "@/lib/api";
import { failureOf, unwrap } from "./api-failure";
import { learnKeys } from "./learn-keys";

/**
 * The queue for one session. It is fetched on entry and never refetched while the
 * session runs (the session works through a fixed list), and it is not cached
 * afterwards, so the next visit starts from a fresh queue.
 */
export function useReviewQueue(language: string) {
  const query = useQuery({
    queryKey: learnKeys.queue(language),
    queryFn: async ({ signal }) =>
      unwrap(
        await apiRequest(reviewQueuePath(language), reviewQueueSchema, {
          signal,
        }),
      ).cards,
    networkMode: "always",
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return {
    cards: query.data,
    isLoading: query.isPending,
    error: failureOf(query.error),
    retry: () => {
      void query.refetch();
    },
  };
}

/** Sends one answer. Not a mutation: the session tracks each answer's delivery itself. */
export function useSubmitReview(language: string) {
  return useCallback(
    (answer: ReviewAnswer): Promise<Result<ReviewResult, ApiClientError>> =>
      apiRequest(reviewsPath(language), reviewResultSchema, {
        method: "POST",
        body: answer,
      }),
    [language],
  );
}
