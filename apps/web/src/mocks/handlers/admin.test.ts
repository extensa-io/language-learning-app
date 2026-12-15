import {
  adminUserPath,
  adminUsersPath,
  mePath,
  meResponseSchema,
  userListResponseSchema,
  userSummarySchema,
} from "@parlot/contracts";
import { adminUser, learnerA } from "@parlot/contracts/fixtures";
import { describe, expect, it } from "vitest";
import { setMockSession } from "../session-store";

function send(path: string, init?: RequestInit): Promise<Response> {
  return fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json" },
  });
}

const asAdmin = () => {
  setMockSession("admin");
};

const newUser = {
  email: "new.person@parlot.test",
  displayName: "New Person",
  role: "learner",
  password: "correct-horse-staple-99",
};

describe("admin mock handlers", () => {
  it("lists the accounts sorted by email, validated against the contract", async () => {
    asAdmin();
    const body = userListResponseSchema.parse(
      await (await send(adminUsersPath)).json(),
    );
    expect(body.users.map((user) => user.email)).toEqual([
      "admin@parlot.test",
      "bruno@parlot.test",
      "cleo@parlot.test",
      "lea@parlot.test",
    ]);
    expect(body.users.find((user) => user.status === "disabled")).toBeDefined();
  });

  it("answers 401 signed out and 403 to a learner on every admin route", async () => {
    const routes = [
      [adminUsersPath, "GET"],
      [adminUsersPath, "POST"],
      [adminUserPath(adminUser.id), "PATCH"],
    ] as const;
    for (const [path, method] of routes) {
      setMockSession(null);
      const body = method === "GET" ? {} : { body: "{}" };
      expect(
        (await send(path, { method, ...body })).status,
        `${method} ${path} signed out`,
      ).toBe(401);
      setMockSession("learner");
      expect(
        (await send(path, { method, ...body })).status,
        `${method} ${path} learner`,
      ).toBe(403);
    }
  });

  it("creates a user, rejects a duplicate email and an invalid body", async () => {
    asAdmin();
    const created = await send(adminUsersPath, {
      method: "POST",
      body: JSON.stringify(newUser),
    });
    expect(created.status).toBe(201);
    const text = await created.text();
    expect(text).not.toContain(newUser.password);
    expect(userSummarySchema.parse(JSON.parse(text))).toMatchObject({
      email: newUser.email,
      status: "active",
      sharedKeyEnabled: false,
    });

    const duplicate = await send(adminUsersPath, {
      method: "POST",
      body: JSON.stringify({ ...newUser, email: "LEA@parlot.test" }),
    });
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ code: "conflict" });

    const invalid = await send(adminUsersPath, {
      method: "POST",
      body: JSON.stringify({ ...newUser, password: "short" }),
    });
    expect(invalid.status).toBe(400);
  });

  it("updates status, role and the shared key, and reports unknown ids and bad bodies", async () => {
    asAdmin();
    const update = async (id: string, body: unknown) =>
      send(adminUserPath(id), { method: "PATCH", body: JSON.stringify(body) });
    const disabled = userSummarySchema.parse(
      await (await update(learnerA.id, { status: "disabled" })).json(),
    );
    expect(disabled.status).toBe("disabled");
    const promoted = userSummarySchema.parse(
      await (await update(learnerA.id, { role: "admin" })).json(),
    );
    expect(promoted).toMatchObject({ role: "admin", status: "disabled" });
    expect(
      (await update("665f1c2ab3d4e5f6a7b8c999", { role: "admin" })).status,
    ).toBe(404);
    expect((await update(learnerA.id, {})).status).toBe(400);
    expect((await update("not-an-id", { role: "admin" })).status).toBe(400);
  });

  it("stops an admin disabling or demoting themselves, but allows harmless self changes", async () => {
    asAdmin();
    const update = (body: unknown) =>
      send(adminUserPath(adminUser.id), {
        method: "PATCH",
        body: JSON.stringify(body),
      });
    for (const body of [{ status: "disabled" }, { role: "learner" }]) {
      const refused = await update(body);
      expect(refused.status).toBe(403);
      expect(await refused.json()).toMatchObject({ code: "forbidden" });
    }
    expect((await update({ role: "admin" })).status).toBe(200);
    expect((await update({ status: "active" })).status).toBe(200);
    expect((await update({ sharedKeyEnabled: true })).status).toBe(200);
  });

  it("carries a shared-key change over to the learner's reported AI source", async () => {
    asAdmin();
    await send(adminUserPath(learnerA.id), {
      method: "PATCH",
      body: JSON.stringify({ sharedKeyEnabled: false }),
    });
    setMockSession("learner");
    const me = meResponseSchema.parse(await (await send(mePath)).json());
    expect(me.ai.source).toBe("none");
  });

  it("carries an admin's own shared-key change over to their reported AI source", async () => {
    asAdmin();
    const source = async () =>
      meResponseSchema.parse(await (await send(mePath)).json()).ai.source;
    expect(await source()).toBe("none");
    await send(adminUserPath(adminUser.id), {
      method: "PATCH",
      body: JSON.stringify({ sharedKeyEnabled: true }),
    });
    expect(await source()).toBe("shared");
  });

  it.each([
    ["error:rate_limited", 429],
    ["http:503", 503],
  ])("simulates ?mock=%s on the list", async (mock, status) => {
    asAdmin();
    expect((await send(`${adminUsersPath}?mock=${mock}`)).status).toBe(status);
  });
});
