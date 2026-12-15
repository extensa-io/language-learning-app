import {
  aiTestPath,
  apiKeyParamsSchema,
  apiKeyPutSchema,
  apiKeyRoute,
  apiKeysPath,
  meUpdateSchema,
  mePath,
  type AiTestResult,
} from "@parlot/contracts";
import {
  apiErrorNeedsApiKey,
  apiErrorUnauthenticated,
  apiErrorValidation,
} from "@parlot/contracts/fixtures";
import { delay, http, HttpResponse } from "msw";
import {
  deleteMockKey,
  listMockKeys,
  mockMe,
  putMockKey,
  setMockDisplayName,
  sourceFor,
} from "../account-store";
import { getMockSession } from "../session-store";
import { failureFor } from "./failure";
import { readMockCondition } from "./mock-condition";

const invalidKeyBody = {
  code: "validation_error",
  message: "That doesn't look like a valid API key. Check it and try again.",
} as const;

const unauthenticated = (): Response =>
  HttpResponse.json(apiErrorUnauthenticated, { status: 401 });

/**
 * Stateful mock of profile, API keys and the AI test. The submitted key is
 * validated and then dropped: only its last four characters are kept.
 * Conditions (`network`, `http:<status>`, `loading`, `error:<code>`) apply to
 * every endpoint, so each typed failure can be simulated per request.
 */
export const settingsHandlers = [
  http.patch(mePath, async ({ request }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return unauthenticated();
    const body = meUpdateSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!body.success)
      return HttpResponse.json(apiErrorValidation, { status: 400 });
    setMockDisplayName(user, body.data.displayName);
    return HttpResponse.json(mockMe(user));
  }),
  http.get(apiKeysPath, async ({ request }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return unauthenticated();
    return HttpResponse.json({ keys: listMockKeys(user) });
  }),
  http.put(apiKeyRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return unauthenticated();
    const route = apiKeyParamsSchema.safeParse(params);
    const body = apiKeyPutSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!route.success || !body.success)
      return HttpResponse.json(invalidKeyBody, { status: 400 });
    return HttpResponse.json(
      putMockKey(user, route.data.provider, body.data.key.slice(-4)),
    );
  }),
  http.delete(apiKeyRoute, async ({ request, params }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return unauthenticated();
    const route = apiKeyParamsSchema.safeParse(params);
    if (!route.success)
      return HttpResponse.json(apiErrorValidation, { status: 400 });
    deleteMockKey(user, route.data.provider);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(aiTestPath, async ({ request }) => {
    const failure = await failureFor(readMockCondition(request));
    if (failure) return failure;
    const user = getMockSession();
    if (user === null) return unauthenticated();
    await delay(150);
    // Read the account once, after the delay, so source and key agree.
    const source = sourceFor(user);
    if (source === "none")
      return HttpResponse.json(apiErrorNeedsApiKey, { status: 403 });
    // The gateway prefers OpenAI, then Anthropic.
    const keys = listMockKeys(user);
    const own = keys.find((k) => k.provider === "openai") ?? keys[0];
    const result: AiTestResult =
      source === "byok" && own
        ? {
            ok: true,
            source: "byok",
            provider: own.provider,
            model:
              own.provider === "openai" ? "gpt-6-luna" : "claude-haiku-5-5",
            latencyMs: 412,
          }
        : {
            ok: true,
            source: "shared",
            provider: "bedrock",
            model: "us.anthropic.claude-haiku-5-5",
            latencyMs: 530,
          };
    return HttpResponse.json(result);
  }),
];
