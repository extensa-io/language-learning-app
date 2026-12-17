import { errorCodeSchema } from "@parlot/contracts";
import { act, renderHook } from "@testing-library/react";
import type { ApiClientError } from "@/lib/api";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  errorCopy,
  failureCopy,
  genericFailureCopy,
  rateLimitCooldownMs,
} from "./error-copy";
import { useRetryCooldown } from "./use-retry-cooldown";

describe("error copy", () => {
  it("has friendly copy for every contract error code and both web codes", () => {
    for (const code of [
      ...errorCodeSchema.options,
      "network_error",
      "invalid_response",
    ] as const) {
      expect(errorCopy[code], code).toMatch(/\S/);
    }
  });

  it("never blames the learner, shows internals, or guilt-trips", () => {
    const banned =
      /you (failed|forgot|missed|lost)|stack|exception|mongo|500|undefined|null|ticket|backend/i;
    for (const [code, text] of Object.entries(errorCopy)) {
      expect(text, code).not.toMatch(banned);
      expect(text, code).toMatch(/[.]$/);
    }
    expect(genericFailureCopy).not.toMatch(banned);
  });

  it("uses the shared copy for a code, and keeps a validation message that names the field", () => {
    expect(
      failureCopy({ code: "rate_limited", message: "raw server text" }),
    ).toBe(errorCopy.rate_limited);
    expect(
      failureCopy({
        code: "validation_error",
        message: "Add a little more text.",
      }),
    ).toBe("Add a little more text.");
    expect(failureCopy(undefined)).toBe(genericFailureCopy);
  });
});

describe("retry cooldown", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("holds a retry briefly after a rate limit, and never for other failures", () => {
    vi.useFakeTimers();
    const limited: ApiClientError = { code: "rate_limited", message: "" };
    const { result, rerender } = renderHook(
      ({ failure }) => useRetryCooldown(failure),
      { initialProps: { failure: limited } },
    );
    expect(result.current).toBe(true);
    act(() => {
      vi.advanceTimersByTime(rateLimitCooldownMs);
    });
    expect(result.current).toBe(false);

    rerender({ failure: { ...limited } });
    expect(result.current).toBe(true);

    rerender({ failure: { code: "provider_error", message: "" } });
    expect(result.current).toBe(false);
  });
});
