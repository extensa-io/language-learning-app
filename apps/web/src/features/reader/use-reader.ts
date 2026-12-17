import {
  articleDetailSchema,
  articlePath,
  itemsPath,
  learnItemSchema,
  wordLookupSchema,
  wordPath,
  type ArticleDetail,
  type WordLookup,
} from "@parlot/contracts";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useCallback, useRef } from "react";
import { failureOf, unwrap } from "@/features/learn/api-failure";
import { learnKeys } from "@/features/learn/learn-keys";
import { libraryKeys } from "@/features/library/library-keys";
import { apiRequest } from "@/lib/api";

/**
 * One article with the learner's word statuses. Always refetched on entry, so an
 * article deleted elsewhere is not shown from the cache.
 */
export function useArticle(language: string, id: string) {
  const query = useQuery({
    queryKey: libraryKeys.article(language, id),
    queryFn: async ({ signal }): Promise<ArticleDetail> =>
      unwrap(
        await apiRequest(articlePath(language, id), articleDetailSchema, {
          signal,
        }),
      ),
    networkMode: "always",
    retry: false,
    staleTime: 0,
  });
  return {
    article: query.data,
    isLoading: query.isPending,
    error: failureOf(query.error),
    retry: () => {
      void query.refetch();
    },
  };
}

function wordQuery(language: string, lexemeId: string) {
  return {
    queryKey: libraryKeys.word(language, lexemeId),
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<WordLookup> =>
      unwrap(
        await apiRequest(wordPath(language, lexemeId), wordLookupSchema, {
          signal,
        }),
      ),
    networkMode: "always" as const,
    retry: false,
  };
}

/** The word's lemma, part of speech and gloss, loaded when its popover opens. */
export function useWordInfo(language: string, lexemeId: string | null) {
  const query = useQuery({
    ...wordQuery(language, lexemeId ?? ""),
    enabled: lexemeId !== null,
  });
  return {
    word: query.data,
    isLoading: lexemeId !== null && query.isPending,
    error: failureOf(query.error),
    retry: () => {
      void query.refetch();
    },
  };
}

/** Warms the cache on hover and focus, so the popover usually opens with its content. */
export function usePrefetchWord(language: string) {
  const queryClient = useQueryClient();
  return useCallback(
    (lexemeId: string) => {
      queryClient.query(wordQuery(language, lexemeId)).catch(() => undefined);
    },
    [queryClient, language],
  );
}

function setLemmaStatus(
  queryClient: QueryClient,
  language: string,
  articleId: string,
  lexemeId: string,
  from: "unknown" | "learning",
  to: "unknown" | "learning",
): void {
  queryClient.setQueryData<ArticleDetail>(
    libraryKeys.article(language, articleId),
    (article) =>
      article === undefined
        ? article
        : {
            ...article,
            tokens: article.tokens.map((token) =>
              token.lexemeId === lexemeId && token.status === from
                ? { ...token, status: to }
                : token,
            ),
          },
  );
}

/**
 * Adds a word to the learner's reviews. Every occurrence on the page changes at once;
 * a failure puts them back. One request per lexeme at a time: a second press while the
 * first is in flight does nothing.
 */
export function useAddWord(language: string, articleId: string) {
  const queryClient = useQueryClient();
  const inFlight = useRef(new Set<string>());
  const mutation = useMutation({
    mutationFn: async (lexemeId: string) =>
      unwrap(
        await apiRequest(itemsPath(language), learnItemSchema, {
          method: "POST",
          body: { lexemeId },
        }),
      ),
    onMutate: async (lexemeId) => {
      // A read that started before the add would bring back the old status.
      await queryClient.cancelQueries({
        queryKey: libraryKeys.article(language, articleId),
      });
      setLemmaStatus(
        queryClient,
        language,
        articleId,
        lexemeId,
        "unknown",
        "learning",
      );
    },
    onError: (_error, lexemeId) => {
      setLemmaStatus(
        queryClient,
        language,
        articleId,
        lexemeId,
        "learning",
        "unknown",
      );
    },
    onSuccess: (_item, lexemeId) => {
      // Keep the word as learning until a read that includes the add replaces it.
      setLemmaStatus(
        queryClient,
        language,
        articleId,
        lexemeId,
        "unknown",
        "learning",
      );
      // The server's numbers replace ours: the meter, the other lists, and the review queue.
      void queryClient.invalidateQueries({
        queryKey: libraryKeys.article(language, articleId),
      });
      void queryClient.invalidateQueries({
        queryKey: libraryKeys.list(language),
      });
      void queryClient.invalidateQueries({
        queryKey: learnKeys.progress(language),
      });
      void queryClient.invalidateQueries({
        queryKey: learnKeys.queue(language),
      });
    },
  });

  const add = useCallback(
    async (lexemeId: string): Promise<boolean> => {
      if (inFlight.current.has(lexemeId)) return false;
      inFlight.current.add(lexemeId);
      try {
        await mutation.mutateAsync(lexemeId);
        return true;
      } catch {
        return false;
      } finally {
        inFlight.current.delete(lexemeId);
      }
    },
    [mutation],
  );

  return {
    add,
    pendingLexeme: mutation.isPending ? mutation.variables : undefined,
    failedLexeme: mutation.isError ? mutation.variables : undefined,
    failure: failureOf(mutation.error),
  };
}
