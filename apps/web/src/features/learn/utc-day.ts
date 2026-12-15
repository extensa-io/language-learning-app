import { useEffect, useRef, useState } from "react";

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
  // The newest callback, kept apart from the timer so a new function identity on a
  // re-render never cancels a rollover that is about to fire.
  const latest = useRef(onNewDay);
  useEffect(() => {
    latest.current = onNewDay;
  }, [onNewDay]);
  useEffect(() => {
    const timer = setTimeout(
      () => {
        setToday(utcDayOf(new Date()));
        latest.current?.();
      },
      msUntilNextUtcDay(new Date()) + 1000,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [today]);
  return today;
}
