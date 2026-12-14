import {
  errorHttpStatus,
  errorCodeSchema,
  loginPath,
  loginRequestSchema,
  logoutPath,
  mePath,
} from "@parlot/contracts";
import { delay, http, HttpResponse } from "msw";
import {
  apiErrorUnauthenticated,
  apiErrorValidation,
  mockAccounts,
  mockErrorBodies,
  mockPassword,
  type MockUserKey,
} from "../fixtures/auth";
import { getMockSession, setMockSession } from "../session-store";
import { readMockCondition, type MockCondition } from "./mock-condition";

/** A failure for the shared conditions, or `undefined` to run the handler. */
async function failureFor(
  condition: MockCondition,
): Promise<Response | undefined> {
  switch (condition.kind) {
    case "network":
      return HttpResponse.error();
    case "http":
      return new HttpResponse(null, { status: condition.status });
    case "named": {
      if (condition.name === "loading") await delay("infinite");
      const code = errorCodeSchema.safeParse(
        condition.name.startsWith("error:")
          ? condition.name.slice("error:".length)
          : "",
      );
      const body = code.success ? mockErrorBodies[code.data] : undefined;
      return code.success && body
        ? HttpResponse.json(body, { status: errorHttpStatus[code.data] })
        : undefined;
    }
    case "default":
      return undefined;
  }
}

function accountFor(email: string, password: string): MockUserKey | null {
  if (password !== mockPassword) return null;
  const keys: readonly MockUserKey[] = ["learner", "admin"];
  return keys.find((key) => mockAccounts[key].user.email === email) ?? null;
}

/**
 * Stateful mock auth. Conditions: `network`, `http:<status>`, `loading`,
 * `error:<code>`. Wrong credentials answer 401 like the real API.
 */
export const authHandlers = [
  http.post(loginPath, async ({ request }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const body = loginRequestSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!body.success)
      return HttpResponse.json(apiErrorValidation, { status: 400 });
    const user = accountFor(body.data.email, body.data.password);
    if (user === null)
      return HttpResponse.json(apiErrorUnauthenticated, { status: 401 });
    setMockSession(user);
    return HttpResponse.json(mockAccounts[user]);
  }),
  http.post(logoutPath, async ({ request }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    setMockSession(null);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(mePath, async ({ request }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    return user === null
      ? HttpResponse.json(apiErrorUnauthenticated, { status: 401 })
      : HttpResponse.json(mockAccounts[user]);
  }),
];
