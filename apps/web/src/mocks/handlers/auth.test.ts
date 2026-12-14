import {
  apiErrorSchema,
  loginPath,
  logoutPath,
  mePath,
  meResponseSchema,
} from "@parlot/contracts";
import { describe, expect, it } from "vitest";
import { mockPassword } from "../fixtures/auth";
import { setMockSession } from "../session-store";

const learnerEmail = "lea@parlot.test";

function login(email: string, password: string, query = ""): Promise<Response> {
  return fetch(`${loginPath}${query}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

describe("mock auth handlers", () => {
  it("starts signed in as the learner and answers with a valid MeResponse", async () => {
    const response = await fetch(mePath);
    expect(response.status).toBe(200);
    const me = meResponseSchema.parse(await response.json());
    expect(me.user.role).toBe("learner");
  });

  it("logs in with valid credentials and keeps the session", async () => {
    setMockSession(null);
    expect((await fetch(mePath)).status).toBe(401);
    const response = await login("ADMIN@parlot.test ", mockPassword);
    expect(response.status).toBe(200);
    expect(meResponseSchema.parse(await response.json()).user.role).toBe(
      "admin",
    );
    const me = meResponseSchema.parse(await (await fetch(mePath)).json());
    expect(me.user.role).toBe("admin");
  });

  it("answers wrong credentials with one generic 401", async () => {
    const wrongPassword = await login(learnerEmail, "nope");
    const unknownEmail = await login("nobody@parlot.test", mockPassword);
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    const bodies = [
      apiErrorSchema.parse(await wrongPassword.json()),
      apiErrorSchema.parse(await unknownEmail.json()),
    ];
    expect(bodies[0]).toStrictEqual(bodies[1]);
    expect(bodies[0]?.code).toBe("unauthenticated");
  });

  it("rejects a malformed body with validation_error", async () => {
    const response = await fetch(loginPath, { method: "POST", body: "{}" });
    expect(response.status).toBe(400);
    expect(apiErrorSchema.parse(await response.json()).code).toBe(
      "validation_error",
    );
  });

  it("simulates rate limiting with a contract error body", async () => {
    const response = await login(
      learnerEmail,
      mockPassword,
      "?mock=error:rate_limited",
    );
    expect(response.status).toBe(429);
    expect(apiErrorSchema.parse(await response.json()).code).toBe(
      "rate_limited",
    );
  });

  it.each(["internal_error", "not_found", "budget_exceeded"] as const)(
    "fails login and logout with %s instead of succeeding",
    async (code) => {
      const query = `?mock=error:${code}`;
      const loginResponse = await login(learnerEmail, mockPassword, query);
      expect(apiErrorSchema.parse(await loginResponse.json()).code).toBe(code);
      const logoutResponse = await fetch(`${logoutPath}${query}`, {
        method: "POST",
      });
      expect(logoutResponse.ok).toBe(false);
      expect((await fetch(mePath)).status).toBe(200);
    },
  );

  it("logs out with 204 and then answers 401", async () => {
    const response = await fetch(logoutPath, { method: "POST" });
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    const me = await fetch(mePath);
    expect(me.status).toBe(401);
    expect(apiErrorSchema.parse(await me.json()).code).toBe("unauthenticated");
  });
});
