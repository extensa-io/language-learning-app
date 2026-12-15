import type { ProgressSummary } from "@parlot/contracts";
import type { Bar } from "./bar-chart";

/**
 * Formats a UTC calendar day (`YYYY-MM-DD`) for display. The formatter is pinned to
 * UTC so the date never shifts with the viewer's timezone.
 */
export function formatDay(day: string, style: "short" | "long"): string {
  const [year, month, date] = day.split("-").map(Number);
  if (year === undefined || month === undefined || date === undefined)
    return day;
  const instant = new Date(Date.UTC(year, month - 1, date));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: style === "short" ? "short" : "long",
    ...(style === "long" ? { month: "short", day: "numeric" } : {}),
  }).format(instant);
}

/** Only the entry for the current UTC day is highlighted, so a stale payload never labels yesterday "Today". */
export function chartBars(progress: ProgressSummary, today: string): Bar[] {
  return progress.reviewsLast7Days.map(({ day, count }) => ({
    key: day,
    label: formatDay(day, "short"),
    description: formatDay(day, "long"),
    value: count,
    highlight: day === today,
  }));
}
