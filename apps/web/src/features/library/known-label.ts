/** "92% known": a plain range, so no good or bad coloring. */
export const knownLabel = (ratio: number): string =>
  `${String(Math.round(ratio * 100))}% known`;
