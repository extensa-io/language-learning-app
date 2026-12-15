import type { Rating, ReviewCard } from "@parlot/contracts";
import { useId } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { partOfSpeechLabel, ratings } from "./ratings";

type Props = {
  card: ReviewCard;
  /** Language code of the word, for the `lang` attribute. */
  language: string;
  revealed: boolean;
  onReveal: () => void;
  onRate: (rating: Rating) => void;
};

/** One flashcard: the word first, then the answer and the four ratings after reveal. */
export function Flashcard({
  card,
  language,
  revealed,
  onReveal,
  onRate,
  revealRef,
  ratingRef,
}: Props & {
  revealRef: React.Ref<HTMLButtonElement>;
  ratingRef: React.Ref<HTMLButtonElement>;
}) {
  const wordId = useId();
  return (
    <div className="space-y-6 rounded-xl border bg-card p-6 text-center shadow-sm">
      <div id={wordId} className="space-y-1">
        <p className="reading mx-auto text-4xl font-semibold" lang={language}>
          {card.lemma}
        </p>
        <p className="text-sm text-muted-foreground">
          {partOfSpeechLabel(card.pos)}
          {card.isNew ? " · new word" : ""}
        </p>
      </div>

      <div aria-live="polite" className="min-h-12">
        {revealed &&
          (card.gloss === null ? (
            <p className="text-muted-foreground">
              No translation available yet.{" "}
              <Link
                to="/settings/ai"
                className="text-primary-text underline underline-offset-4"
              >
                Set up AI access
              </Link>{" "}
              to see one.
            </p>
          ) : (
            <p className="text-xl">{card.gloss}</p>
          ))}
      </div>

      {revealed ? (
        <div
          role="group"
          aria-label="How well did you remember it?"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {ratings.map(({ rating, label, key }, position) => (
            <Button
              key={rating}
              ref={position === 0 ? ratingRef : undefined}
              variant="outline"
              className="min-h-11"
              aria-keyshortcuts={key}
              onClick={() => {
                onRate(rating);
              }}
            >
              {label}
              <kbd
                aria-hidden="true"
                className="hidden rounded border px-1 text-xs text-muted-foreground lg:inline"
              >
                {key}
              </kbd>
            </Button>
          ))}
        </div>
      ) : (
        <Button
          ref={revealRef}
          aria-describedby={wordId}
          size="lg"
          className="min-h-11"
          onClick={onReveal}
        >
          Show answer
        </Button>
      )}
    </div>
  );
}
