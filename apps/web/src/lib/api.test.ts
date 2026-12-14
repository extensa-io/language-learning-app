import {
  apiErrorInternal,
  apiErrorNotFound,
  healthInvalidMissingVersion,
  healthInvalidNotJsonObject,
  healthOk,
} from "@parlot/contracts/fixtures";
import { healthPath, healthResponseSchema } from "@parlot/contracts";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { server } from "@/mocks/server";
import { jsonResponse } from "@/mocks/json-response";
import { apiRequest, noContent, webErrorCodeSchema } from "./api";

const path = "/api/test";

function respond(response: () => Response | Promise<Response>): void {
  server.use(http.all(path, response));
}

describe("apiRequest", () => {
  it("returns the parsed body when it matches the schema", async () => {
    const result = await apiRequest(healthPath, healthResponseSchema);
    expect(result).toEqual({ ok: true, value: healthOk });
  });

  it("sends credentials, JSON headers and a JSON body", async () => {
    respond(() => new HttpResponse(null, { status: 204 }));
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await apiRequest(path, noContent, { method: "POST", body: { a: 1 } });
    const init = fetchSpy.mock.calls[0]?.[1];
    fetchSpy.mockRestore();
    expect(init).toMatchObject({
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ a: 1 }),
    });
  });

  it.each([
    ["a schema mismatch", () => jsonResponse(healthInvalidMissingVersion)],
    ["a non-object body", () => jsonResponse(healthInvalidNotJsonObject)],
    ["malformed JSON", () => new HttpResponse("{not json", { status: 200 })],
    [
      "an empty body without noContent",
      () => new HttpResponse(null, { status: 204 }),
    ],
  ])("returns invalid_response for %s", async (_name, response) => {
    respond(response);
    const result = await apiRequest(path, healthResponseSchema);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("invalid_response");
  });

  it("returns invalid_response for malformed JSON even when the schema accepts undefined", async () => {
    respond(() => new HttpResponse("{not json", { status: 200 }));
    const result = await apiRequest(path, z.string().optional());
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid_response", status: 200 },
    });
  });

  it("succeeds on 204 and on an empty 200 only with noContent", async () => {
    respond(() => new HttpResponse(null, { status: 204 }));
    expect(await apiRequest(path, noContent)).toEqual({
      ok: true,
      value: undefined,
    });
    respond(() => new HttpResponse("", { status: 200 }));
    expect(await apiRequest(path, noContent)).toEqual({
      ok: true,
      value: undefined,
    });
  });

  it("returns invalid_response when noContent gets a body", async () => {
    respond(() => HttpResponse.json(healthOk));
    const result = await apiRequest(path, noContent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("invalid_response");
  });

  it("returns network_error when the request fails", async () => {
    respond(() => HttpResponse.error());
    const result = await apiRequest(path, healthResponseSchema);
    expect(result).toEqual({
      ok: false,
      error: { code: "network_error", message: expect.any(String) as string },
    });
  });

  it("returns network_error when the request times out", async () => {
    respond(async () => {
      await delay("infinite");
      return HttpResponse.json(healthOk);
    });
    const result = await apiRequest(path, healthResponseSchema, {
      timeoutMs: 20,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("network_error");
  });

  it("returns network_error for gateway statuses without an error body", async () => {
    for (const status of [502, 503, 504]) {
      respond(() => new HttpResponse("Bad gateway", { status }));
      const result = await apiRequest(path, healthResponseSchema);
      expect(result).toMatchObject({
        ok: false,
        error: { code: "network_error", status },
      });
    }
  });

  it("passes through a valid server error body", async () => {
    respond(() => HttpResponse.json(apiErrorNotFound, { status: 404 }));
    expect(await apiRequest(path, healthResponseSchema)).toEqual({
      ok: false,
      error: { ...apiErrorNotFound, status: 404 },
    });
    respond(() => HttpResponse.json(apiErrorInternal, { status: 500 }));
    expect(await apiRequest(path, healthResponseSchema)).toEqual({
      ok: false,
      error: { ...apiErrorInternal, status: 500 },
    });
  });

  it("reserves validation_error for 400 and 422", async () => {
    const body = { code: "validation_error", message: "Name is required." };
    for (const status of [400, 422]) {
      respond(() => HttpResponse.json(body, { status }));
      expect(await apiRequest(path, healthResponseSchema)).toEqual({
        ok: false,
        error: { ...body, status },
      });
      respond(() => new HttpResponse("nope", { status }));
      expect(await apiRequest(path, healthResponseSchema)).toMatchObject({
        ok: false,
        error: { code: "validation_error", status },
      });
    }
    respond(() => HttpResponse.json(body, { status: 500 }));
    expect(await apiRequest(path, healthResponseSchema)).toMatchObject({
      ok: false,
      error: { code: "invalid_response", status: 500 },
    });
  });

  it("returns invalid_response for other errors without a valid body", async () => {
    respond(() => new HttpResponse("teapot", { status: 418 }));
    expect(await apiRequest(path, healthResponseSchema)).toMatchObject({
      ok: false,
      error: { code: "invalid_response", status: 418 },
    });
  });
});

describe("webErrorCodeSchema", () => {
  it("accepts the web-only codes and rejects server codes", () => {
    expect(webErrorCodeSchema.safeParse("invalid_response").success).toBe(true);
    expect(webErrorCodeSchema.safeParse("network_error").success).toBe(true);
    expect(webErrorCodeSchema.safeParse("not_found").success).toBe(false);
  });
});
