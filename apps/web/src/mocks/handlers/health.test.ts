import {
  apiErrorSchema,
  healthPath,
  healthResponseSchema,
} from "@parlot/contracts";
import { describe, expect, it } from "vitest";

const url = (mock?: string) =>
  mock === undefined
    ? healthPath
    : `${healthPath}?mock=${encodeURIComponent(mock)}`;

describe("health mock handler", () => {
  it.each([
    [undefined, "ok"],
    ["db-down", "down"],
    ["unknown-name", "ok"],
  ])("?mock=%s returns a valid health fixture", async (mock, db) => {
    const response = await fetch(url(mock));
    expect(response.status).toBe(200);
    const body = healthResponseSchema.parse(await response.json());
    expect(body.db).toBe(db);
  });

  it("?mock=invalid returns a body that fails the health schema", async () => {
    const response = await fetch(url("invalid"));
    expect(healthResponseSchema.safeParse(await response.json()).success).toBe(
      false,
    );
  });

  it("?mock=network fails the request", async () => {
    await expect(fetch(url("network"))).rejects.toThrow();
  });

  it.each([404, 500, 503])(
    "?mock=http:%i returns a contract error body",
    async (status) => {
      const response = await fetch(url(`http:${String(status)}`));
      expect(response.status).toBe(status);
      expect(apiErrorSchema.safeParse(await response.json()).success).toBe(
        true,
      );
    },
  );

  it("?mock=http:401 returns the status with no body", async () => {
    const response = await fetch(url("http:401"));
    expect(response.status).toBe(401);
    expect(await response.text()).toBe("");
  });

  it("ignores an out-of-range http status", async () => {
    const response = await fetch(url("http:200"));
    expect(healthResponseSchema.safeParse(await response.json()).success).toBe(
      true,
    );
  });

  it("falls back to the page URL condition", async () => {
    window.history.replaceState(null, "", "/?mock=db-down");
    try {
      const response = await fetch(healthPath);
      expect(healthResponseSchema.parse(await response.json()).db).toBe("down");
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });
});
