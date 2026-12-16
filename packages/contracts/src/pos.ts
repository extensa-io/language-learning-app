import { z } from "zod";

/** spaCy universal part-of-speech tags, including `SPACE` for whitespace tokens. */
export const posSchema = z.enum([
  "ADJ",
  "ADP",
  "ADV",
  "AUX",
  "CCONJ",
  "DET",
  "INTJ",
  "NOUN",
  "NUM",
  "PART",
  "PRON",
  "PROPN",
  "PUNCT",
  "SCONJ",
  "SPACE",
  "SYM",
  "VERB",
  "X",
]);

export type Pos = z.infer<typeof posSchema>;
