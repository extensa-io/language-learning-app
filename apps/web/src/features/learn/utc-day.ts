import { useEffect, useState } from "react";

export const utcDayOf = (date: Date): string => date.toISOString().slice(0, 10);

/** Milliseconds from `now` until the next UTC midnight. */
export function msUntilNextUtcDay(now: Date): number {
  return (
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) -
    now.getTime()
  );
}

/**
 * The current UTC calendar day, updated at each UTC midnight. `onNewDay` runs when
 * the day changes, so a page left open can refetch data that is keyed to the day.
 */
export function useUtcToday(onNewDay?: () => void): string {
  const [today, setToday] = useState(() => utcDayOf(new Date()));
  useEffect(() => {
    const timer = setTimeout(
      () => {
        setToday(utcDayOf(new Date()));
        onNewDay?.();
      },
      msUntilNextUtcDay(new Date()) + 1000,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [today, onNewDay]);
  return today;
}
