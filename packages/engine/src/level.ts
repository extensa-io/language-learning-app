/** Levels a learner can start at. */
export const cefrLevels = ["A1", "A2", "B1", "B2", "C1"] as const;

export type CefrLevel = (typeof cefrLevels)[number];

export type LearningPath = "beginner" | "reader";

/** Upper rank bound of the band below each level; lemmas up to it count as known. */
export const baselineRanks: Readonly<Record<CefrLevel, number>> = {
  A1: 0,
  A2: 1_000,
  B1: 2_000,
  B2: 4_000,
  C1: 8_000,
};

export const baselineRankForLevel = (level: CefrLevel): number =>
  baselineRanks[level];

export const pathForLevel = (level: CefrLevel): LearningPath =>
  level === "A1" || level === "A2" ? "beginner" : "reader";
