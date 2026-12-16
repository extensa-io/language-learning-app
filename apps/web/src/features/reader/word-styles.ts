import type { TokenStatus } from "@parlot/contracts";

/**
 * How each status looks. Shape differs as well as color: unknown is a solid underline on a
 * tint, learning a dotted underline, known and ignored plain. Motion is off for those who
 * ask for less.
 */
export const wordClass: Readonly<Record<TokenStatus, string>> = {
  unknown:
    "cursor-pointer rounded-sm bg-word-unknown-bg underline decoration-word-unknown decoration-2 underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60 motion-safe:transition-colors",
  learning:
    "cursor-pointer rounded-sm underline decoration-dotted decoration-word-learning decoration-2 underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60 motion-safe:transition-colors",
  known:
    "cursor-pointer rounded-sm outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60",
  ignored: "",
};

export const statusText: Readonly<Record<TokenStatus, string>> = {
  unknown: "New word",
  learning: "Learning",
  known: "Known",
  ignored: "Not counted",
};
