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
type UpdatableField = (typeof updatableFields)[number];

/**
 * The value each field had before the oldest still-pending optimistic save,
 * so overlapping failed saves put back the last confirmed value rather than
 * another save's unconfirmed one.
 */
const rollbackBaselines = new Map<
  string,
  { value: UserSummary[UpdatableField]; pending: number }
>();

function confirmedValue<K extends UpdatableField>(
  id: string,
  field: K,
  fallback: UserSummary[K],
): UserSummary[K] {
  // The map is only written with values read from the same field.
  return (rollbackBaselines.get(`${id}:${field}`)?.value ??
    fallback) as UserSummary[K];
}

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
      const stillNewest = (field: UpdatableField) =>
        newestRequest.get(`${id}:${field}`) === sequence;
      const before = queryClient
        .getQueryData<UserSummary[]>(adminKeys.users)
        ?.find((user) => user.id === id);
      const baselineKeys: string[] = [];
      if (optimistic && before)
        for (const field of touched) {
          const key = `${id}:${field}`;
          const existing = rollbackBaselines.get(key);
          if (existing) existing.pending += 1;
          else rollbackBaselines.set(key, { value: before[field], pending: 1 });
          baselineKeys.push(key);
        }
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
        // Put back only the fields this change touched, to their confirmed value.
        patchUser(queryClient, id, {
          ...(update.sharedKeyEnabled === undefined ||
          !stillNewest("sharedKeyEnabled")
            ? {}
            : {
                sharedKeyEnabled: confirmedValue(
                  id,
                  "sharedKeyEnabled",
                  before.sharedKeyEnabled,
                ),
              }),
          ...(update.status === undefined || !stillNewest("status")
            ? {}
            : { status: confirmedValue(id, "status", before.status) }),
          ...(update.role === undefined || !stillNewest("role")
            ? {}
            : { role: confirmedValue(id, "role", before.role) }),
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
        for (const key of baselineKeys) {
          const entry = rollbackBaselines.get(key);
          if (entry && --entry.pending <= 0) rollbackBaselines.delete(key);
        }
        refreshUsers(queryClient);
      }
    },
  });
}
