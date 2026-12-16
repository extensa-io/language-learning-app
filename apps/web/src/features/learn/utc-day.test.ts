import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUtcToday } from "./utc-day";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T23:59:58.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useUtcToday", () => {
  it("moves to the next UTC day at midnight and calls the callback once", () => {
    const onNewDay = vi.fn();
    const { result } = renderHook(() => useUtcToday(onNewDay));
    expect(result.current).toBe("2026-12-15");
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current).toBe("2026-12-16");
    expect(onNewDay).toHaveBeenCalledTimes(1);
  });

  it("still rolls over when the callback changes just before midnight", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = renderHook(
      ({ callback }) => useUtcToday(callback),
      { initialProps: { callback: first } },
    );
    act(() => {
      vi.advanceTimersByTime(2500); // 00:00:00.500, before the timer fires
    });
    rerender({ callback: second });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toBe("2026-12-16");
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
