import {
  adminUserRoute,
  adminUsersPath,
  userCreateSchema,
  userIdParamsSchema,
  userListResponseSchema,
  userSummarySchema,
  userUpdateSchema,
} from "@parlot/contracts";
import {
  apiErrorConflict,
  apiErrorForbidden,
  apiErrorNotFound,
  apiErrorUnauthenticated,
  apiErrorValidation,
} from "@parlot/contracts/fixtures";
import { http, HttpResponse } from "msw";
import {
  createMockUser,
  listMockUsers,
  mockAdminId,
  updateMockUser,
} from "../admin-store";
import { getMockSession } from "../session-store";
import { failureFor } from "./failure";
import { readMockCondition } from "./mock-condition";

const selfLockout = {
  code: "forbidden",
  message: "You cannot disable your own account or remove your own admin role.",
} as const;

/** `unauthenticated`, `forbidden` for learners, or `undefined` for an admin session. */
function denied(): Response | undefined {
  const session = getMockSession();
  if (session === null)
    return HttpResponse.json(apiErrorUnauthenticated, { status: 401 });
  if (session !== "admin")
    return HttpResponse.json(apiErrorForbidden, { status: 403 });
  return undefined;
}

/**
 * Stateful mock of the admin user endpoints, following the real rules: learners
 * get 403 on every route, duplicate emails 409, unknown ids 404, and an admin
 * cannot disable or demote themselves. Conditions apply to every endpoint.
 */
export const adminHandlers = [
  http.get(adminUsersPath, async ({ request }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    return (
      denied() ??
      HttpResponse.json(
        userListResponseSchema.parse({ users: listMockUsers() }),
      )
    );
  }),
  http.post(adminUsersPath, async ({ request }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const refused = denied();
    if (refused) return refused;
    const body = userCreateSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!body.success)
      return HttpResponse.json(apiErrorValidation, { status: 400 });
    const user = createMockUser(body.data);
    if (user === null)
      return HttpResponse.json(apiErrorConflict, { status: 409 });
    return HttpResponse.json(userSummarySchema.parse(user), { status: 201 });
  }),
  http.patch(adminUserRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const refused = denied();
    if (refused) return refused;
    const route = userIdParamsSchema.safeParse(params);
    const body = userUpdateSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!route.success || !body.success)
      return HttpResponse.json(apiErrorValidation, { status: 400 });
    if (
      route.data.id === mockAdminId() &&
      (body.data.status === "disabled" || body.data.role === "learner")
    )
      return HttpResponse.json(selfLockout, { status: 403 });
    const user = updateMockUser(route.data.id, body.data);
    if (user === null)
      return HttpResponse.json(apiErrorNotFound, { status: 404 });
    return HttpResponse.json(userSummarySchema.parse(user));
  }),
];
