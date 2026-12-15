import {
  adminUserPath,
  adminUsersPath,
  userListResponseSchema,
  userSummarySchema,
  type Result,
  type UserCreate,
  type UserSummary,
  type UserUpdate,
} from "@parlot/contracts";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { apiRequest, type ApiClientError } from "@/lib/api";
import { meKeys } from "@/features/auth/me-keys";
import { adminKeys } from "./admin-keys";

class AdminUsersFailure extends Error {
  constructor(readonly failure: ApiClientError) {
    super(failure.message);
  }
}

/** The full account list in one request: no paging, sorting or search. */
export function useAdminUsers() {
  const query = useQuery({
    queryKey: adminKeys.users,
    queryFn: async ({ signal }) => {
      const result = await apiRequest(adminUsersPath, userListResponseSchema, {
        signal,
      });
      if (!result.ok) throw new AdminUsersFailure(result.error);
      return result.value.users;
    },
    networkMode: "always",
    retry: false,
  });
  return {
    users: query.data,
    isLoading: query.isPending,
    error:
      query.error instanceof AdminUsersFailure
        ? query.error.failure
        : undefined,
    retry: () => {
      void query.refetch();
    },
  };
}

function refreshUsers(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: adminKeys.users });
  // An admin can change their own shared-key setting, which Settings reads from /me.
  void queryClient.invalidateQueries({ queryKey: meKeys.all });
}

/**
 * Deliberately not `useMutation`: a mutation keeps its variables in the
 * mutation cache, and the variables here include the new account's password.
 */
export function useCreateUser() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const create = useCallback(
    async (
      request: UserCreate,
    ): Promise<Result<UserSummary, ApiClientError>> => {
      setPending(true);
      try {
        const result = await apiRequest(adminUsersPath, userSummarySchema, {
          method: "POST",
          body: request,
        });
        return result;
      } finally {
        setPending(false);
        // A lost response or a conflict can still mean the account exists.
        refreshUsers(queryClient);
      }
    },
    [queryClient],
  );
  return { create, pending };
}

export type UpdateUserRequest = {
  readonly id: string;
  readonly update: UserUpdate;
  /** Show the new value at once and put the old one back if the save fails. */
  readonly optimistic?: boolean;
};

/**
 * The newest request per account field. A response to an older request must
 * not overwrite what a later request for the same field has since put there.
 */
const newestRequest = new Map<string, number>();
let requestCounter = 0;
const updatableFields = ["sharedKeyEnabled", "status", "role"] as const;

function patchUser(
  queryClient: QueryClient,
  id: string,
  fields: Partial<UserSummary>,
): void {
  queryClient.setQueryData<UserSummary[]>(adminKeys.users, (users) =>
    users?.map((user) => (user.id === id ? { ...user, ...fields } : user)),
  );
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    // Fail at once when offline instead of queueing and running later.
    networkMode: "always",
    mutationFn: async ({
      id,
      update,
      optimistic = false,
    }: UpdateUserRequest) => {
      requestCounter += 1;
      const sequence = requestCounter;
      const touched = updatableFields.filter(
        (field) => update[field] !== undefined,
      );
      for (const field of touched)
        newestRequest.set(`${id}:${field}`, sequence);
      const stillNewest = (field: (typeof updatableFields)[number]) =>
        newestRequest.get(`${id}:${field}`) === sequence;
      const before = queryClient
        .getQueryData<UserSummary[]>(adminKeys.users)
        ?.find((user) => user.id === id);
      if (optimistic) {
        await queryClient.cancelQueries({ queryKey: adminKeys.users });
        patchUser(queryClient, id, {
          ...(update.sharedKeyEnabled === undefined
            ? {}
            : { sharedKeyEnabled: update.sharedKeyEnabled }),
          ...(update.status === undefined ? {} : { status: update.status }),
          ...(update.role === undefined ? {} : { role: update.role }),
        });
      }
      const restore = () => {
        if (!optimistic || !before) return;
        // Put back only the fields this change touched.
        patchUser(queryClient, id, {
          ...(update.sharedKeyEnabled === undefined ||
          !stillNewest("sharedKeyEnabled")
            ? {}
            : { sharedKeyEnabled: before.sharedKeyEnabled }),
          ...(update.status === undefined || !stillNewest("status")
            ? {}
            : { status: before.status }),
          ...(update.role === undefined || !stillNewest("role")
            ? {}
            : { role: before.role }),
        });
      };
      try {
        const result = await apiRequest(adminUserPath(id), userSummarySchema, {
          method: "PATCH",
          body: update,
        });
        if (result.ok) {
          // Show what the server saved even if the refetch below fails.
          patchUser(queryClient, id, {
            ...(update.sharedKeyEnabled === undefined ||
            !stillNewest("sharedKeyEnabled")
              ? {}
              : { sharedKeyEnabled: result.value.sharedKeyEnabled }),
            ...(update.status === undefined || !stillNewest("status")
              ? {}
              : { status: result.value.status }),
            ...(update.role === undefined || !stillNewest("role")
              ? {}
              : { role: result.value.role }),
          });
        } else restore();
        return result;
      } catch (error) {
        // Whatever went wrong, the optimistic value must not stay on screen.
        restore();
        throw error;
      } finally {
        refreshUsers(queryClient);
      }
    },
  });
}
