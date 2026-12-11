import type { LogDestination } from "./logger.ts";

/** Collects log lines in memory so tests can assert on what was written. */
export const captureLogs = (): LogDestination & {
  readonly text: () => string;
} => {
  const lines: string[] = [];
  return {
    write: (message: string) => {
      lines.push(message);
    },
    text: () => lines.join(""),
  };
};
