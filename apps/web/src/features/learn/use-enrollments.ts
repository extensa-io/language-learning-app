import {
  enrollmentListResponseSchema,
  enrollmentSchema,
  enrollmentsPath,
  languageListResponseSchema,
  languagesPath,
  type Enrollment,
  type EnrollmentCreate,
} from "@parlot/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { failureOf, unwrap } from "./api-failure";
import { learnKeys } from "./learn-keys";

export function useLanguages() {
  const query = useQuery({
    queryKey: learnKeys.languages,
    queryFn: async ({ signal }) =>
      unwrap(
        await apiRequest(languagesPath, languageListResponseSchema, { signal }),
      ).languages,
    networkMode: "always",
    retry: false,
  });
  return {
    languages: query.data,
    isLoading: query.isPending,
    error: failureOf(query.error),
    retry: () => {
      void query.refetch();
    },
  };
}

/** Enrollments, sorted by the server. Empty for a learner who has not enrolled yet. */
export function useEnrollments() {
  const query = useQuery({
    queryKey: learnKeys.enrollments,
    queryFn: async ({ signal }) =>
      unwrap(
        await apiRequest(enrollmentsPath, enrollmentListResponseSchema, {
          signal,
        }),
      ).enrollments,
    networkMode: "always",
    retry: false,
  });
  return {
    enrollments: query.data,
    isLoading: query.isPending,
    error: failureOf(query.error),
    retry: () => {
      void query.refetch();
    },
  };
}

export function useEnroll() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: async (input: EnrollmentCreate): Promise<Enrollment> =>
      unwrap(
        await apiRequest(enrollmentsPath, enrollmentSchema, {
          method: "POST",
          body: input,
        }),
      ),
    onSuccess: (enrollment) => {
      // Put the saved enrollment into the list at once, so a page opened next sees it
      // even if the refresh below fails or is slow.
      queryClient.setQueryData<Enrollment[]>(learnKeys.enrollments, (list) =>
        list === undefined
          ? list
          : [
              ...list.filter((e) => e.language !== enrollment.language),
              enrollment,
            ].sort((a, b) => a.language.localeCompare(b.language)),
      );
    },
    onSettled: () => {
      // Reconcile with the server either way; a conflict also means it already exists.
      void queryClient.invalidateQueries({ queryKey: learnKeys.enrollments });
    },
  });
}
