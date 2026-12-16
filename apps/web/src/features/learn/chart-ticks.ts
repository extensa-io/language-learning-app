/** Whole-number tick values from 0 up to the largest bar. */
export function axisTicks(max: number): number[] {
  const highest = Math.max(1, max);
  return [...new Set([0, Math.ceil(highest / 2), highest])];
}
