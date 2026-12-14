import { healthDbDown, healthOk } from "@parlot/contracts/fixtures";
import { err, ok } from "@parlot/contracts";
import { describe, expect, it } from "vitest";
import { toHealthState } from "./health-state";

describe("toHealthState", () => {
  it("maps each result to a card state", () => {
    expect(toHealthState(undefined)).toEqual({ kind: "loading" });
    expect(toHealthState(ok(healthOk))).toEqual({
      kind: "ok",
      version: healthOk.version,
    });
    expect(toHealthState(ok(healthDbDown))).toEqual({
      kind: "db-down",
      version: healthDbDown.version,
    });
    expect(
      toHealthState(err({ code: "invalid_response", message: "x" })),
    ).toEqual({ kind: "invalid-response" });
    for (const code of [
      "network_error",
      "internal_error",
      "not_found",
    ] as const)
      expect(toHealthState(err({ code, message: "x" }))).toEqual({
        kind: "unreachable",
      });
  });
});
