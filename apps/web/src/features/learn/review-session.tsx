import type { Rating, ReviewAnswer, ReviewCard } from "@parlot/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useBlocker } from "react-router";
import { Button } from "@/components/ui/button";
import { currentSessionGeneration } from "@/lib/unauthenticated";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { learnKeys } from "./learn-keys";
import { useLearnLanguage } from "./learn-context";
import { LoadError } from "./load-error";
import { failureCopy } from "./error-copy";
import { useRetryCooldown } from "./use-retry-cooldown";
import type { ApiClientError } from "@/lib/api";
import { ratings } from "./ratings";
import { Flashcard } from "./review-card";
import { useReviewQueue, useSubmitReview } from "./use-review";

const maxLatencyMs = 3_600_000;

const emptyTally: Readonly<Record<Rating, number>> = {
  again: 0,
  hard: 0,
  good: 0,
  easy: 0,
};

const cardKey = (card: ReviewCard): string => card.itemId ?? card.lexemeId;

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT")
  );
}

/** `/learn/:lang/review`: loads the queue once, then works through it. */
export function ReviewPage() {
  const language = useLearnLanguage();
  const { cards, isLoading, error, retry } = useReviewQueue(language);

  if (isLoading)
    return (
      <div role="status" aria-label="Loading your review" className="space-y-4">
        <Skeleton className="h-2 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  if (cards === undefined)
    return (
      <LoadError
        error={error}
        retry={retry}
        title="We couldn't load your review"
      />
    );
  if (cards.length === 0) return <CaughtUp />;
  return <ReviewSession key={language} language={language} cards={cards} />;
}

function CaughtUp() {
  const language = useLearnLanguage();
  return (
    <section className="space-y-4 rounded-xl border p-6 text-center">
      <h1 className="text-2xl font-semibold">You&apos;re all caught up</h1>
      <p className="text-muted-foreground">
        Nothing is due right now. Come back later, or see how far you&apos;ve
        come.
      </p>
      <Button asChild>
        <Link to={`/learn/${language}/progress`}>See your progress</Link>
      </Button>
    </section>
  );
}

/**
 * One session over a fixed list of cards. Each rating is sent at once and the next
 * card shows without waiting. A failed send is not retried on its own, because the
 * server may have saved it before the response was lost; it is surfaced with a retry
 * button instead, and leaving the page while answers are unsaved asks first.
 */
function ReviewSession({
  language,
  cards,
}: {
  language: string;
  cards: readonly ReviewCard[];
}) {
  const queryClient = useQueryClient();
  const submit = useSubmitReview(language);
  /** The session this queue belongs to; answers never go out under a different one. */
  const [startedIn] = useState(currentSessionGeneration);
  const [superseded, setSuperseded] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [tally, setTally] = useState(emptyTally);
  const [pending, setPending] = useState(0);
  const [failed, setFailed] = useState<readonly ReviewAnswer[]>([]);
  const [lastFailure, setLastFailure] = useState<ApiClientError>();
  const cooling = useRetryCooldown(lastFailure);
  const shownAt = useRef(0);
  /** The newest card already rated, so a double press cannot rate one card twice. */
  const rated = useRef(-1);
  const revealRef = useRef<HTMLButtonElement>(null);
  const ratingRef = useRef<HTMLButtonElement>(null);

  const total = cards.length;
  const current = cards[index];

  useEffect(() => {
    shownAt.current = Date.now();
  }, [index]);

  useEffect(() => {
    if (!revealed) revealRef.current?.focus();
  }, [index, revealed]);

  useEffect(() => {
    if (revealed) ratingRef.current?.focus();
  }, [revealed]);

  const deliver = useCallback(
    async (answer: ReviewAnswer) => {
      if (startedIn !== currentSessionGeneration()) {
        setSuperseded(true);
        return;
      }
      setPending((count) => count + 1);
      const result = await submit(answer);
      setPending((count) => count - 1);
      if (result.ok)
        void queryClient.invalidateQueries({
          queryKey: learnKeys.progress(language),
        });
      else {
        setLastFailure(result.error);
        setFailed((list) => [...list, answer]);
      }
    },
    [submit, queryClient, language, startedIn],
  );

  const rate = useCallback(
    (rating: Rating) => {
      if (!revealed || current === undefined || rated.current >= index) return;
      rated.current = index;
      const latencyMs = Math.min(
        maxLatencyMs,
        Math.max(0, Date.now() - shownAt.current),
      );
      const answer: ReviewAnswer =
        current.itemId === null
          ? { lexemeId: current.lexemeId, rating, latencyMs }
          : { itemId: current.itemId, rating, latencyMs };
      setTally((counts) => ({ ...counts, [rating]: counts[rating] + 1 }));
      setIndex(index + 1);
      setRevealed(false);
      void deliver(answer);
    },
    [revealed, current, index, deliver],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isTyping(event.target)
      )
        return;
      const match = ratings.find(({ key }) => key === event.key);
      if (match) rate(match.rating);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [rate]);

  const retryFailed = () => {
    const batch = failed;
    setFailed([]);
    for (const answer of batch) void deliver(answer);
  };

  const unsaved = pending > 0 || failed.length > 0;
  // Leaving unmounts the session and its list of unsaved answers, so ask first.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      unsaved && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [unsaved]);

  const leaveGuard =
    blocker.state === "blocked" ? (
      <div role="alert" className="space-y-3 rounded-lg border p-4">
        <p>
          {failed.length > 0
            ? "Some answers haven't been saved. If you leave now, they will be lost."
            : "Your answers are still being saved. If you leave now, a failure would go unnoticed."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => {
              blocker.reset();
            }}
          >
            Stay
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              blocker.proceed();
            }}
          >
            Leave anyway
          </Button>
        </div>
      </div>
    ) : null;

  const supersededNotice = superseded ? (
    <p role="alert" className="rounded-lg border p-4">
      Your session changed, so some answers were not saved. Reload to start a
      new review.
    </p>
  ) : null;

  if (current === undefined)
    return (
      <div className="space-y-4">
        {supersededNotice}
        {leaveGuard}
        <Summary
          language={language}
          total={total}
          tally={tally}
          pending={pending}
          failed={failed.length}
          onRetry={retryFailed}
        />
      </div>
    );

  return (
    <section className="mx-auto max-w-xl space-y-4">
      {supersededNotice}
      {leaveGuard}
      <div className="flex items-center justify-between gap-3">
        <p role="status" className="text-sm text-muted-foreground">
          Card {index + 1} of {total}
        </p>
        <Button asChild variant="ghost" size="sm">
          <Link to="/">Exit</Link>
        </Button>
      </div>
      <Progress value={index} max={total} aria-label="Review progress" />
      {failed.length > 0 && (
        <div role="alert" className="space-y-2 rounded-lg border p-4">
          <p>
            {failed.length === 1
              ? "One answer couldn't be saved."
              : `${String(failed.length)} answers couldn't be saved.`}
            {lastFailure?.code === "rate_limited" &&
              ` ${failureCopy(lastFailure)}`}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={retryFailed}
            disabled={cooling}
          >
            Try again
          </Button>
        </div>
      )}
      <Flashcard
        key={cardKey(current)}
        card={current}
        language={language}
        revealed={revealed}
        onReveal={() => {
          setRevealed(true);
        }}
        onRate={rate}
        revealRef={revealRef}
        ratingRef={ratingRef}
      />
    </section>
  );
}

function Summary({
  language,
  total,
  tally,
  pending,
  failed,
  onRetry,
}: {
  language: string;
  total: number;
  tally: Readonly<Record<Rating, number>>;
  pending: number;
  failed: number;
  onRetry: () => void;
}) {
  if (pending > 0)
    return (
      <p role="status" className="text-center text-muted-foreground">
        Saving your answers…
      </p>
    );
  if (failed > 0)
    return (
      <div role="alert" className="space-y-3 rounded-xl border p-6 text-center">
        <h1 className="text-xl font-semibold">Almost done</h1>
        <p className="text-muted-foreground">
          Some answers couldn&apos;t be saved yet. Nothing is lost, so please
          try again.
        </p>
        <Button onClick={onRetry}>Try again</Button>
      </div>
    );
  return (
    <section className="mx-auto max-w-xl space-y-6 rounded-xl border p-6 text-center">
      <h1 className="text-2xl font-semibold">Nice work!</h1>
      <p>
        You reviewed {total} {total === 1 ? "card" : "cards"}.
      </p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ratings.map(({ rating, label }) => (
          <div key={rating} className="rounded-lg border p-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-semibold">{tally[rating]}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link to="/">Back home</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to={`/learn/${language}/progress`}>See your progress</Link>
        </Button>
      </div>
    </section>
  );
}
