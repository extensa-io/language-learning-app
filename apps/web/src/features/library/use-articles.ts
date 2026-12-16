import {
  articleListResponseSchema,
  articlePath,
  articlesPath,
  articleListItemSchema,
  ok,
  type ArticleCreate,
  type ArticleListItem,
  type Result,
} from "@parlot/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, noContent, type ApiClientError } from "@/lib/api";
import { failureOf, unwrap } from "@/features/learn/api-failure";
import { libraryKeys } from "./library-keys";

/** The learner's articles in a language, newest first. */
export function useArticles(language: string) {
  const query = useQuery({
    queryKey: libraryKeys.list(language),
    queryFn: async ({ signal }): Promise<ArticleListItem[]> =>
      unwrap(
        await apiRequest(articlesPath(language), articleListResponseSchema, {
          signal,
        }),
      ).articles,
    networkMode: "always",
    retry: false,
  });
  return {
    articles: query.data,
    isLoading: query.isPending,
    error: failureOf(query.error),
    retry: () => {
      void query.refetch();
    },
  };
}

/** Adds pasted text. The caller shows the typed error, so a failure is returned, not thrown. */
export function useAddArticle(language: string) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (
      body: ArticleCreate,
    ): Promise<Result<ArticleListItem, ApiClientError>> =>
      apiRequest(articlesPath(language), articleListItemSchema, {
        method: "POST",
        body,
      }),
    onSuccess: (result) => {
      if (result.ok)
        void queryClient.invalidateQueries({
          queryKey: libraryKeys.list(language),
        });
    },
  });
  return { add: mutation.mutateAsync, pending: mutation.isPending };
}

/**
 * Deletes an article. A 404 means it is already gone (a retry after a lost 204), so it
 * counts as deleted.
 */
export function useDeleteArticle(language: string) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (
      id: string,
    ): Promise<Result<undefined, ApiClientError>> => {
      const result = await apiRequest(articlePath(language, id), noContent, {
        method: "DELETE",
      });
      return !result.ok && result.error.code === "not_found"
        ? ok(undefined)
        : result;
    },
    onSuccess: (result) => {
      if (!result.ok) return;
      void queryClient.invalidateQueries({
        queryKey: libraryKeys.list(language),
      });
    },
  });
  return { remove: mutation.mutateAsync, pending: mutation.isPending };
}
