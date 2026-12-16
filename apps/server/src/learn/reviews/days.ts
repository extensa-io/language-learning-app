const dayMs = 24 * 60 * 60 * 1000;

/** Midnight UTC at the start of `now`'s UTC day. */
export const startOfUtcDay = (now: Date): Date =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

/** The last millisecond of `now`'s UTC day. */
export const endOfUtcDay = (now: Date): Date =>
  new Date(startOfUtcDay(now).getTime() + dayMs - 1);

/** `day` shifted by whole UTC days. */
export const addUtcDays = (day: Date, days: number): Date =>
  new Date(day.getTime() + days * dayMs);

/** `YYYY-MM-DD` of a UTC day. */
export const utcDayKey = (day: Date): string => day.toISOString().slice(0, 10);
