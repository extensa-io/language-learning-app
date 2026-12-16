import type { CefrLevel } from "@parlot/contracts";

export type LevelOption = {
  readonly level: CefrLevel;
  readonly title: string;
  readonly description: string;
};

/** Plain-language descriptions, so learners can place themselves without knowing the CEFR scale. */
export const levelOptions: readonly LevelOption[] = [
  {
    level: "A1",
    title: "A1 · Just starting",
    description: "I know a few words, or none yet.",
  },
  {
    level: "A2",
    title: "A2 · Getting by",
    description: "I can handle simple, everyday phrases.",
  },
  {
    level: "B1",
    title: "B1 · Finding my feet",
    description:
      "I can manage common situations and follow the main points of clear texts.",
  },
  {
    level: "B2",
    title: "B2 · Confident",
    description:
      "I can follow most conversations and articles and express myself fairly fluently.",
  },
  {
    level: "C1",
    title: "C1 · Advanced",
    description: "I can read demanding texts and rarely need a dictionary.",
  },
];
