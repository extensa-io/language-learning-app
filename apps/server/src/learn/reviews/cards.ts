import type { FsrsCard } from "@parlot/db";
import type { EngineCard } from "@parlot/engine";

/** The stored card as the engine takes it: a missing `last_review` is absent. */
export const engineCard = ({ last_review, ...card }: FsrsCard): EngineCard =>
  last_review === undefined ? card : { ...card, last_review };
