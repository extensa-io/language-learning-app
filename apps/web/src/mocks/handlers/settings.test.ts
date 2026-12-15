import {
  aiTestPath,
  aiTestResultSchema,
  apiKeyListResponseSchema,
  apiKeyPath,
  apiKeySummarySchema,
  apiKeysPath,
  mePath,
  meResponseSchema,
} from "@parlot/contracts";
import { describe, expect, it } from "vitest";
import { setMockSharedKey } from "../account-store";
import { setMockSession } from "../session-store";

const goodKey = "sk-ant-EXAMPLEEXAMPLEEXAMPLE-wxyz";

function send(path: string, init?: RequestInit): Promise<Response> {
  return fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json" },
  });
}

describe("settings mock handlers", () => {
  it("keeps only the last four characters of a saved key and never echoes it", async () => {
    const put = await send(apiKeyPath("anthropic"), {
      method: "PUT",
      body: JSON.stringify({ key: goodKey }),
    });
    const text = await put.text();
    expect(put.status).toBe(200);
    expect(text).not.toContain(goodKey);
    expect(apiKeySummarySchema.parse(JSON.parse(text)).last4).toBe("wxyz");

    const list = await send(apiKeysPath);
    const listText = await list.text();
    expect(listText).not.toContain(goodKey);
    expect(
      apiKeyListResponseSchema.parse(JSON.parse(listText)).keys,
    ).toHaveLength(1);
  });

  it("changes the reported source as keys come and go", async () => {
    const source = async () =>
      meResponseSchema.parse(await (await send(mePath)).json()).ai.source;
    expect(await source()).toBe("shared");
    await send(apiKeyPath("openai"), {
      method: "PUT",
      body: JSON.stringify({ key: goodKey }),
    });
    expect(await source()).toBe("byok");
    expect(
      (await send(apiKeyPath("openai"), { method: "DELETE" })).status,
    ).toBe(204);
    expect(await source()).toBe("shared");
    setMockSharedKey("learner", false);
    expect(await source()).toBe("none");
  });

  it("rejects an invalid key or provider with a validation error", async () => {
    const short = await send(apiKeyPath("openai"), {
      method: "PUT",
      body: JSON.stringify({ key: "short" }),
    });
    expect(short.status).toBe(400);
    const provider = await send("/api/me/api-keys/cohere", {
      method: "PUT",
      body: JSON.stringify({ key: goodKey }),
    });
    expect(provider.status).toBe(400);
  });

  it("updates the display name", async () => {
    const response = await send(mePath, {
      method: "PATCH",
      body: JSON.stringify({ displayName: "  New Name " }),
    });
    expect(meResponseSchema.parse(await response.json()).user.displayName).toBe(
      "New Name",
    );
    expect(
      (
        await send(mePath, {
          method: "PATCH",
          body: JSON.stringify({ displayName: " " }),
        })
      ).status,
    ).toBe(400);
  });

  it("answers the AI test per source", async () => {
    const shared = aiTestResultSchema.parse(
      await (await send(aiTestPath, { method: "POST" })).json(),
    );
    expect(shared).toMatchObject({
      source: "shared",
      provider: "bedrock",
      model: "us.anthropic.claude-haiku-5-5",
    });
    await send(apiKeyPath("anthropic"), {
      method: "PUT",
      body: JSON.stringify({ key: goodKey }),
    });
    const own = aiTestResultSchema.parse(
      await (await send(aiTestPath, { method: "POST" })).json(),
    );
    expect(own).toMatchObject({ source: "byok", provider: "anthropic" });
    await send(apiKeyPath("anthropic"), { method: "DELETE" });
    setMockSharedKey("learner", false);
    const none = await send(aiTestPath, { method: "POST" });
    expect(none.status).toBe(403);
    expect(await none.json()).toMatchObject({ code: "needs_api_key" });
  });

  it("prefers OpenAI when both keys are saved", async () => {
    for (const provider of ["anthropic", "openai"] as const)
      await send(apiKeyPath(provider), {
        method: "PUT",
        body: JSON.stringify({ key: goodKey }),
      });
    const result = aiTestResultSchema.parse(
      await (await send(aiTestPath, { method: "POST" })).json(),
    );
    expect(result).toMatchObject({
      source: "byok",
      provider: "openai",
      model: "gpt-6-luna",
    });
  });

  it("reports no access when the last key is deleted while the test runs", async () => {
    setMockSharedKey("learner", false);
    await send(apiKeyPath("openai"), {
      method: "PUT",
      body: JSON.stringify({ key: goodKey }),
    });
    const pending = send(aiTestPath, { method: "POST" });
    await send(apiKeyPath("openai"), { method: "DELETE" });
    const response = await pending;
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "needs_api_key" });
  });

  it.each([
    ["error:provider_error", 502],
    ["error:rate_limited", 429],
    ["http:503", 503],
  ])("simulates ?mock=%s on the AI test", async (mock, status) => {
    const response = await send(`${aiTestPath}?mock=${mock}`, {
      method: "POST",
    });
    expect(response.status).toBe(status);
  });

  it("answers 401 on every endpoint when signed out", async () => {
    setMockSession(null);
    for (const [path, method] of [
      [mePath, "PATCH"],
      [apiKeysPath, "GET"],
      [apiKeyPath("openai"), "PUT"],
      [apiKeyPath("openai"), "DELETE"],
      [aiTestPath, "POST"],
    ] as const) {
      const response = await send(path, {
        method,
        ...(method === "GET" ? {} : { body: "{}" }),
      });
      expect(response.status, `${method} ${path}`).toBe(401);
    }
  });
});
